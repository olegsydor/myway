import {DemoLink} from "../demo/DemoControls"
import {inDemo} from "../demo/mode.ts"
import { alignments, arrangeSelection, moveCloser, patterns, type Arrangement } from "./arrangement";
import { SelectionPanel } from "./SelectionPanel";
import { Icon } from "../shell/Icon";
import { MapTooltip } from "./MapTooltip";
import { usePanelCamera } from "./usePanelCamera";
import { mapPresentation } from "./mapPresentation";
import { useEntitlements } from "../auth/entitlements";
import { registerWorkspace } from "../auth/workspaceLifecycle";
import { GRAPH_APPEARANCE } from "./graphAppearance.ts";
import { useWorkspaceTitle } from "./useWorkspaceTitle";
import { useLayoutViewport } from "./useLayoutViewport";
import { MapZoom } from "../shell/MapZoom";
import { ConnectionDetails, ItemDetails } from "../shell/ItemDetails";
import { WorkspacePanel } from "../shell/WorkspacePanel";
import { GraphEditor, type EditorActions, type Session } from "../shell/GraphEditor";
import { endpoint } from "../shared/graphEditor";
import { PathPanel } from "./PathPanel";
import { useExploration } from "./useExploration";
import { anchor, shellScale } from "./mapGeometry";
import { useWorkspacePanel } from "../shell/useWorkspacePanel";
import { ApplicationShell } from "../shell/ApplicationShell";
import { ApplicationBar } from "../shell/ApplicationBar";
import { useWorkspaceCommands } from "./workspaceCommands";
import { areaMembers, translateAreaItems } from "./annotationMove";
import { AnnotationControls, AnnotationDeleteDialog, type AnnotationDragMode } from "./AnnotationControls";
import { AnnotationTooltip } from "./AnnotationTooltip";
import { AnnotationLayer } from "./AnnotationLayer";
import { isEditableTarget } from "./graphShortcuts";
import { useAnnotationWorkspace } from "./useAnnotationWorkspace";
import { clearNodeHighlights, clearEdgeHighlights, type ResizeHandle } from "./annotationInteraction";
import type { Annotation } from "../shared/annotations";
import { GraphDeleteDialog } from "./GraphDeleteDialog";
import { createGraphDeletionController, ordinaryDeleteIdentity, EMPTY_DELETE_STATE, type DeleteState } from "./graphDeletion";
import { useGraphShortcuts } from "./useGraphShortcuts";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  Profiler,
  type PointerEvent as ReactPointerEvent,
} from "react";

import {
  applyNodeChanges,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type NodeChange,
  type ReactFlowInstance,
} from "@xyflow/react";

import { Graph, layout as dagreLayout } from "@dagrejs/dagre";

import {
  findBranchNodeIds,
} from "../shared/graphAlgorithms";

import "@xyflow/react/dist/style.css";

import {
  deleteEdge,
  deleteNode,
  fetchEdgeTypes,
  fetchNodeTypes,
} from "../shared/api";

import {
  toReactFlowElements,
  type ReactFlowEdge,
  type ReactFlowNode,
} from "./adapter";

import type { EdgeType, GraphResponse, NodeType } from "../shared/types";
import { GraphSearchPanel } from "./GraphSearchPanel";

import { usePersistentLayout } from "./usePersistentLayout";
import { LayoutControls, LayoutMessages } from "./LayoutControls";

import { MyWayNode } from "./MyWayNode";
import { MyWayEdge } from "./MyWayEdge";

import {
  reconcileGroup,
  rectanglesIntersect,
  selectGroupMembers,
  toggleGroupMember,
  translateMembers,
  type ManualGroup,
} from "../shared/manualGroups";

import {
  LayoutDiagnostics,
  layoutDiagnosticsEnabled,
} from "./layoutDiagnostics";

interface ReactFlowGraphProps {
  profileName?: string;
  graph: GraphResponse;
  recoveryScope: string | null;
  onGraphChanged: () => Promise<void>;
}

const NODE_WIDTH = 160;

type LayoutName = "grid" | "circle" | "dagre";

function positionNodes(
  nodes: ReactFlowNode[],
  edges: ReactFlowEdge[],
  layoutName: LayoutName,
): ReactFlowNode[] {
  if (layoutName === "grid") {
    const columns = Math.ceil(Math.sqrt(nodes.length));

    const dx = Math.max(200,...nodes.map(n=>n.data.width+24));
    const dy = Math.max(100,...nodes.map(n=>(n.height ?? 50)+24));
    return nodes.map((node, index) => ({
      ...node,
      position: {
        x: (index % columns) * dx,
        y: Math.floor(index / columns) * dy,
      },
    }));
  }

  if (layoutName === "circle") {
    const nodeCount = Math.max(nodes.length, 1);
    const radius = nodeCount===1 ? 0 : Math.max(250, nodeCount * 25, ...nodes.map(n=>(n.data.width+24)/(2*Math.sin(Math.PI/nodeCount))));

    return nodes.map((node, index) => {
      const angle = (2 * Math.PI * index) / nodeCount;

      return {
        ...node,
        position: {
          x: radius * Math.cos(angle),
          y: radius * Math.sin(angle),
        },
      };
    });
  }

  const dagreGraph = new Graph({
    multigraph: true,
  });

  dagreGraph.setGraph({
    rankdir: "LR",
    nodesep: 60,
    ranksep: 100,
    marginx: 30,
    marginy: 30,
  });

  dagreGraph.setDefaultEdgeLabel(() => ({}));

  for (const node of nodes) {
    dagreGraph.setNode(node.id, {
      width: node.data.width,
      height: node.height ?? 50,
    });
  }

  for (const edge of edges) {
    dagreGraph.setEdge(edge.source, edge.target, {}, edge.id);
  }

  dagreLayout(dagreGraph);

  return nodes.map((node) => {
    const dagreNode = dagreGraph.node(node.id);

    return {
      ...node,
      position: {
        x: (dagreNode.x ?? 0) - anchor.x,
        y: (dagreNode.y ?? 0) - anchor.y,
      },
    };
  });
}

const reactFlowNodeTypes = {
  myWay: MyWayNode,
};

const reactFlowEdgeTypes = {
  myWay: MyWayEdge,
};

interface ReactFlowMetrics {
  adapterMs: number;
  initializationMs: number;
  firstRenderMs: number | null;
  layoutMs: number | null;
}

interface BranchSelection {
  graph: GraphResponse;
  anchorId: string;
  nodeIds: Set<string>;
}

interface SelectionRectangle {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

interface RectangleGesture {
  pointerId: number;
  startX: number;
  startY: number;
  additive: boolean;
}

const RECTANGLE_DRAG_THRESHOLD = 5;

export function ReactFlowGraph({
  graph: graphData,
  profileName,
  recoveryScope,
  onGraphChanged,
}: ReactFlowGraphProps) {
  const instanceRef = useRef<ReactFlowInstance<
    ReactFlowNode,
    ReactFlowEdge
  > | null>(null);

  const diagnosticsRef = useRef<LayoutDiagnostics | null>(null);

if (
  diagnosticsRef.current === null &&
  layoutDiagnosticsEnabled(window.location.search)
) {
  diagnosticsRef.current = new LayoutDiagnostics(1000);
}

useEffect(() => {
  const diagnostics = diagnosticsRef.current;

  if (!diagnostics) return;

  diagnostics.startLongTaskObserver();

  return () => {
    diagnostics.dispose();
    diagnosticsRef.current = null;
  };
}, []);

  const currentLayoutRef = useRef<LayoutName>("dagre");

  const [rawNodes, setNodes] = useNodesState<ReactFlowNode>([]);

  useEffect(() => {
  diagnosticsRef.current?.record({
    kind: "graph-render",
    atMs: performance.now(),
    nodeCount: rawNodes.length,
  });
});

  const [rawEdges, setEdges, onEdgesChange] = useEdgesState<ReactFlowEdge>([]);

  const [isDeletingNode, setIsDeletingNode] = useState(false);

  const [isDeletingEdge, setIsDeletingEdge] = useState(false);
  const [isRefreshingGraph, setIsRefreshingGraph] = useState(false);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [metadataEditing, setMetadataEditing] = useState(false);
  const [annotationBusy, setAnnotationBusy] = useState(false);
  const [flowReady, setFlowReady] = useState(false);
  const [writing, setWriting] = useState(false);
  const graphBusy = writing || isDeletingNode || isDeletingEdge || isRefreshingGraph;
  const [session, setSession] = useState<Session | null>(null);
  const dragged = useRef(false);
  const [reloadTypes, setReloadTypes] = useState(0);
  const [editorStatus, setEditorStatus] = useState("");
  const editor = useRef<EditorActions>(null);
  const placement = useRef<{node_id:number; x:number; y:number} | null>(null);
  useEffect(() => {
    if (!editorStatus) return;
    const timer = setTimeout(() => setEditorStatus(""), 4000);
    return () => clearTimeout(timer);
  }, [editorStatus]);
  const layout = usePersistentLayout({
    nodes:rawNodes,
    annotations,
    setAnnotations,
    annotationBusy, metadataEditing,
    diagnostics: diagnosticsRef.current,
    recoveryScope,
    nodeIds: graphData.nodes.map((node) => node.id),
    setNodes,
    graphBusy,
    fallback: () => {
      const elements = toReactFlowElements(graphData);
      return positionNodes(elements.nodes, elements.edges, "dagre");
    },
    onSwitched: () => {
      annotationWorkspace.reset();
      setBranchSelection(null);
      setManualGroup(null);
    },
    onRestored: () => {},
  });

  const camera = useLayoutViewport({ scope: recoveryScope, id: layout.active?.id ?? null,
    startupReady: layout.startupReady, flowReady, transition: layout.cameraTransition, instance: instanceRef });

  useWorkspaceTitle(layout.active?.name ?? null, layout.dirty,
    layout.startupReady && layout.phase !== "load-error");


  function exportDiagnostics() {
  const diagnostics = diagnosticsRef.current;

  if (!diagnostics) return;

  const json = diagnostics.exportJson();
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `myway-layout-diagnostics-${Date.now()}.json`;

  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    URL.revokeObjectURL(url);
  }
}

  async function refreshGraphForLayout() {
    if (layout.blocked || layout.isLocked()) return;
    setIsRefreshingGraph(true);
    try {
      await onGraphChanged();
      setActionMessage("Graph refreshed; working positions preserved");
    } catch (cause) {
      setActionMessage(cause instanceof Error ? cause.message : "Failed to refresh graph");
    } finally {
      setIsRefreshingGraph(false);
    }
  }

  const [connectionId, setConnectionId] = useState<number | null>(null);
  const ordinaryTarget = useRef<string | null>(null);
  const [deleteState, setDeleteState] = useState<DeleteState>(EMPTY_DELETE_STATE);
  const [selectedElement, setSelectedElement] = useState("None");
  const [selectedNodeForEdit, setSelectedNodeForEdit] =
    useState<ReactFlowNode | null>(null);

  const [branchSelection, setBranchSelection] =
    useState<BranchSelection | null>(null);

  // A canonical graph refresh invalidates the previous branch.
  const activeBranch =
    branchSelection?.graph === graphData ? branchSelection : null;

  const [manualGroup, setManualGroup] =
    useState<ManualGroup | null>(null);

  const activeManualGroup =
    manualGroup && manualGroup.nodeIds.size > 0
      ? manualGroup
      : null;

  const rectangleGestureRef = useRef<RectangleGesture | null>(null);

  const [selectionRectangle, setSelectionRectangle] =
    useState<SelectionRectangle | null>(null);

  const { plan, refresh: refreshPlan } = useEntitlements();
  const nodeLimit = plan?.limits.nodes ?? null;
  const nodeLimitReached = nodeLimit !== null && (plan?.usage.nodes ?? 0) >= nodeLimit;
  const annotationLimit = plan?.limits.annotations_per_layout ?? null;
  const annotationCeiling = annotationLimit === null ? null : Math.max(annotationLimit, layout.savedAnnotationCount);
  const annotationLocked = layout.locked || !layout.startupReady || graphBusy ||
    rawNodes.some((node) => node.dragging) || Boolean(deleteState.target);
  const [moveLocked, setMoveLocked] = useState(false);
  const annotationWorkspace = useAnnotationWorkspace({
    annotations, setAnnotations, locked: annotationLocked, creationLimit: annotationCeiling ?? undefined,
    toGraph: (point) => instanceRef.current?.screenToFlowPosition(point, { snapToGrid: false }) ?? point,
    onBusy: setAnnotationBusy,
    moveItems: moveLocked ? undefined : (origins, dx, dy, group) => {
      layout.history.describe("move with items", group);
      setNodes(current => translateAreaItems(current, origins, dx, dy));
    },
    onEnterAnnotation: () => {
      rectangleGestureRef.current = null;
      setSelectionRectangle(null);
    },
  });
  const annotationMode = annotationWorkspace.mode === "annotation";
  const panel = useWorkspacePanel(annotationMode, recoveryScope);
  const [showSelection, setShowSelection] = useState(false);
  const group = activeBranch ?? activeManualGroup;
  const selectionOpen = group && panel.open && showSelection && !session && !annotationMode && !panel.context;
  const exploring = !selectionOpen && panel.open && !panel.context && panel.view === "search" && !session;
  const fitItems = useCallback((ids:number[]) => {
    requestAnimationFrame(() => {
      const flow = instanceRef.current;
      if (!flow || !ids.length) return;
      const wanted = new Set(ids);
      const targets = flow.getNodes().filter(n => wanted.has(n.data.originalId));
      if (!targets.length) return;
      // Fit the original CP3 footprints between the header, inspector and map controls.
      const frame = document.querySelector(".react-flow-container")!.getBoundingClientRect();
      const right = document.querySelector(".workspace-panel:not([hidden])")?.getBoundingClientRect().left ?? frame.right;
      const bottom = Math.min(frame.bottom, ...Array.from(document.querySelectorAll(".dock,.map-zoom"),
        el => el.getBoundingClientRect().top));
      const left = Math.min(...targets.map(n => n.position.x+anchor.x-n.data.width/2));
      const top = Math.min(...targets.map(n => n.position.y+anchor.y-25));
      const width = Math.max(...targets.map(n => n.position.x+anchor.x+n.data.width/2))-left;
      const height = Math.max(...targets.map(n => n.position.y+anchor.y+25))-top;
      const header = document.querySelector(".application-shell__bar")!.getBoundingClientRect().bottom;
      const offset = Math.max(0,header-frame.top);
      const w = right-frame.left, h = bottom-frame.top-offset;
      const zoom = Math.max(.05,Math.min(shellScale(innerWidth),(w-88)/width,(h-60)/height));
      void flow.setViewport({zoom,x:w/2-(left+width/2)*zoom,y:offset+h/2-(top+height/2)*zoom});
    });
  }, []);
  const nav = useExploration(graphData,exploring,fitItems);
  const { visibility, paused, trace } = nav;
  const nodes = useMemo(()=>paused || !visibility.hiddenNodes.size ? rawNodes :
    rawNodes.map(n=>({...n,hidden:visibility.hiddenNodes.has(n.data.originalId)})),
    [rawNodes,paused,visibility]);
  const { selected: area, moving, preview, armed } = annotationWorkspace;
  const members = useMemo(() => moving ?? (area && area.kind !== "text"
    ? areaMembers(area, rawNodes) : new Map()), [area, rawNodes, moving]);
  const hiddenMembers = nodes.filter(n => n.hidden && members.has(n.id)).length;
  const canMoveArea = !moveLocked && members.size > hiddenMembers;
  useLayoutEffect(() => {
    if (armed && (!canMoveArea || annotationLocked || !panel.open)) annotationWorkspace.arm(null);
  }, [armed, canMoveArea, annotationLocked, panel.open, annotationWorkspace]);
  // Only React Flow sees preview positions. History and recovery read rawNodes.
  const displayedNodes = useMemo(() => {
    if (!moving && (!armed || !canMoveArea)) return nodes;
    const projected = moving && preview && area
      ? translateAreaItems(nodes, moving, preview.x-area.x, preview.y-area.y) : nodes;
    return projected.map(n => members.has(n.id) ? {...n, className:"area-member"} : n);
  }, [nodes, members, moving, armed, canMoveArea, preview, area]);

  function focusAnnotation(item: Annotation) {
    const flow = instanceRef.current;
    if (!flow) return;
    const frame = document.querySelector(".react-flow-container")!.getBoundingClientRect();
    const panelLeft = document.querySelector(".workspace-panel")!.getBoundingClientRect().left;
    const top = document.querySelector(".application-shell__bar")!.getBoundingClientRect().bottom-frame.top;
    const bottom = document.querySelector(".dock")!.getBoundingClientRect().top-frame.top;
    const w = panelLeft-frame.left, h = bottom-top;
    const visual = document.querySelector<HTMLElement>(`[data-annotation-visual="${item.id}"]`);
    const width = item.kind === "text" ? visual?.offsetWidth || 1 : item.width;
    const height = item.kind === "text" ? visual?.offsetHeight || 1 : item.height;
    const zoom = Math.max(.05,Math.min(1,(w-80)/width,(h-64)/height));
    void flow.setViewport({zoom,x:w/2-(item.x+width/2)*zoom,y:top+h/2-(item.y+height/2)*zoom});
    document.querySelector<HTMLElement>(".react-flow-container")?.focus({preventScroll:true});
  }
  const edges = useMemo(()=>paused || !visibility.hiddenEdges.size ? rawEdges :
    rawEdges.map(e=>({...e,hidden:visibility.hiddenEdges.has(e.data!.originalId)})),
    [rawEdges,paused,visibility]);
  const visibleManualCount = activeManualGroup
    ? nodes.filter(
        (node) => activeManualGroup.nodeIds.has(node.id) && !node.hidden,
      ).length
    : 0;

  const [annotationDragMode, setAnnotationDragMode] = useState<AnnotationDragMode>("pan");
  const [annotationSpace, setAnnotationSpace] = useState(false);
  const selectClick = useRef(false);
  const annotationSelect = annotationMode && annotationWorkspace.tool === "select" && !annotationLocked &&
    !annotationWorkspace.editor && !annotationWorkspace.deleteTarget;
  const annotationPan = annotationSelect &&
    (annotationDragMode === "move" ? annotationSpace : !annotationSpace);
  useEffect(() => {
    if (!annotationSelect) {
      setAnnotationSpace(false);
      return;
    }
    function press(event: KeyboardEvent) {
      if (event.code !== "Space" || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.target instanceof Element && event.target.closest(
        'input, textarea, select, button, a, [contenteditable], [role="textbox"], [role="dialog"], dialog',
      )) return;
      event.preventDefault();
      if (event.target === document.body && document.querySelector(".annotation-selection")) {
        document.querySelector<HTMLElement>(".react-flow-container")?.focus({preventScroll:true});
      }
      setAnnotationSpace(true);
    }
    function clear() { setAnnotationSpace(false); }
    function release(event: KeyboardEvent) { if (event.code === "Space") clear(); }
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", release);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", release);
      window.removeEventListener("blur", clear);
    };
  }, [annotationSelect]);

  function annotationHits(x: number, y: number) {
    return document.elementsFromPoint(x, y)
      .map(element => element.closest<HTMLElement>("[data-annotation-id]")?.dataset.annotationId)
      .filter((id): id is string => Boolean(id));
  }
  const isLayoutLocked = layout.isLocked;

  function handleRectanglePointerDown(
    event: ReactPointerEvent<HTMLDivElement>,
  ) {
    if (moveLocked || annotationMode || layout.isLocked() || event.button !== 0 || !event.shiftKey) {
      return;
    }

    const target = event.target;

    if (!(target instanceof Element)) {
      return;
    }

    // Start only on empty canvas, including its background.
    if (
      !target.closest(".react-flow__pane, .react-flow__background") ||
      target.closest(
        ".react-flow__node, .react-flow__edge, " +
        ".react-flow__controls, .react-flow__panel",
      )
    ) {
      return;
    }

    // Prevent Shift gestures from starting React Flow's own selection.
    event.preventDefault();
    event.stopPropagation();

    if (activeBranch) {
      return;
    }

    rectangleGestureRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      additive: event.ctrlKey || event.metaKey,
    };

    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleRectanglePointerMove(
    event: ReactPointerEvent<HTMLDivElement>,
  ) {
    const gesture = rectangleGestureRef.current;

    if (!gesture || gesture.pointerId !== event.pointerId) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const distance = Math.hypot(
      event.clientX - gesture.startX,
      event.clientY - gesture.startY,
    );

    if (distance < RECTANGLE_DRAG_THRESHOLD && !selectionRectangle) {
      return;
    }

    setSelectionRectangle({
      startX: gesture.startX,
      startY: gesture.startY,
      endX: event.clientX,
      endY: event.clientY,
    });
  }

  function handleRectanglePointerUp(
    event: ReactPointerEvent<HTMLDivElement>,
  ) {
    const gesture = rectangleGestureRef.current;

    if (!gesture || gesture.pointerId !== event.pointerId) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    rectangleGestureRef.current = null;
    setSelectionRectangle(null);

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    const distance = Math.hypot(
      event.clientX - gesture.startX,
      event.clientY - gesture.startY,
    );

    if (
      activeBranch ||
      (!selectionRectangle && distance < RECTANGLE_DRAG_THRESHOLD)
    ) {
      return;
    }

    const left = Math.min(gesture.startX, event.clientX);
    const right = Math.max(gesture.startX, event.clientX);
    const top = Math.min(gesture.startY, event.clientY);
    const bottom = Math.max(gesture.startY, event.clientY);

    const visibleIds = new Set(
      nodes.filter((node) => !node.hidden).map((node) => node.id),
    );

    const capturedIds = new Set<string>();

    // Measure rendered node bounds in the same screen coordinates
    // as the pointer. This automatically accounts for pan and zoom.
    const nodeElements =
      event.currentTarget.querySelectorAll<HTMLElement>(
        ".react-flow__node[data-id]",
      );

    for (const element of nodeElements) {
      const nodeId = element.dataset.id;

      if (!nodeId || !visibleIds.has(nodeId)) {
        continue;
      }

      const bounds = (element.querySelector(".my-way-node") ?? element).getBoundingClientRect();

      if (
        bounds.width > 0 &&
        bounds.height > 0 &&
        rectanglesIntersect(bounds, { left, right, top, bottom })
      ) {
        capturedIds.add(nodeId);
      }
    }

    if (!session) {
      event.currentTarget.focus({preventScroll:true});
      setShowSelection(true);
      panel.openSearch(undefined,false);
    }
    setManualGroup((currentGroup) =>
      selectGroupMembers(currentGroup, capturedIds, gesture.additive),
    );
  }

  function handleRectanglePointerCancel(
    event: ReactPointerEvent<HTMLDivElement>,
  ) {
    if (rectangleGestureRef.current?.pointerId !== event.pointerId) {
      return;
    }

    rectangleGestureRef.current = null;
    setSelectionRectangle(null);

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }


  const groupKeyHandler = useRef<(event: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    const memberIds =
      activeBranch?.nodeIds ?? activeManualGroup?.nodeIds;

    if (annotationMode || !memberIds) {
      groupKeyHandler.current = () => {};
      return;
    }

    const handleBranchKeyDown = (event: KeyboardEvent) => {
      if (isLayoutLocked() || !nodes.some(n=>!n.hidden && memberIds.has(n.id))) return;
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      if (target instanceof Element && target.closest("dialog")) return;

      if (target instanceof HTMLElement && target.closest("button, a, [role=slider]")) return;
      if (
        target instanceof HTMLElement &&
        (
          target.isContentEditable ||
          target.closest(
            "input, textarea, select, [role='textbox'], " +
            "[role='combobox'], [role='slider'], [role='spinbutton']",
          )
        )
      ) {
        return;
      }

      const step = event.shiftKey ? 50 : 10;
      let dx = 0;
      let dy = 0;

      switch (event.key) {
        case "ArrowLeft":
          dx = -step;
          break;
        case "ArrowRight":
          dx = step;
          break;
        case "ArrowUp":
          dy = -step;
          break;
        case "ArrowDown":
          dy = step;
          break;
        default:
          return;
      }

      event.preventDefault();
      event.stopPropagation();

      layout.history.describe(activeBranch ? "move branch" : "move group");
      setNodes((currentNodes) =>
        currentNodes.map((node) => {
          if (!memberIds.has(node.id)) {
            return node;
          }

          return {
            ...node,
            position: {
              x: node.position.x + dx,
              y: node.position.y + dy,
            },
          };
        }),
      );
    };

    groupKeyHandler.current = handleBranchKeyDown;

    return () => {
      groupKeyHandler.current = () => {};
    };
  }, [activeBranch, activeManualGroup, nodes, setNodes, isLayoutLocked, annotationMode, layout.history]);

  // React Flow can emit more positions (including mouseup) after Esc.
  // Ignore those until the drag ends, and roll back only this gesture.
  const drag = useRef<{ start: Map<string, ReactFlowNode["position"]>; cancelled: boolean } | null>(null);
  const cancelDrag = useCallback(() => {
    const gesture = drag.current;
    if (!gesture || gesture.cancelled) return;
    gesture.cancelled = true;
    setNodes(current => current.map(node => {
      const position = gesture.start.get(node.id);
      return position ? { ...node, position, dragging: false } : node;
    }));
  }, [setNodes]);
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || !drag.current) return;
      event.preventDefault();
      event.stopPropagation();
      cancelDrag();
    }
    window.addEventListener("keydown", escape, true);
    window.addEventListener("pointercancel", cancelDrag, true);
    return () => {
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("pointercancel", cancelDrag, true);
    };
  }, [cancelDrag]);

  const handleNodesChange = useCallback(
  (changes: NodeChange<ReactFlowNode>[]) => {
    if (drag.current?.cancelled) changes = changes.filter(change => change.type !== "position");
    if (annotationMode) changes = changes.filter((change) => change.type === "dimensions");
    for (const change of changes) {
      if (change.type === "select") {
        if (change.selected) ordinaryTarget.current = change.id;
        else if (ordinaryTarget.current === change.id) ordinaryTarget.current = null;
      }
    }
    const startedAt = performance.now();
    const diagnostics = diagnosticsRef.current;

    if (diagnostics) {
      const changeTypes: Record<string, number> = {};

      for (const change of changes) {
        changeTypes[change.type] =
          (changeTypes[change.type] ?? 0) + 1;
      }

      diagnostics.record({
        kind: "node-change-batch",
        atMs: startedAt,
        nodeCount: nodes.length,
        changeCount: changes.length,
        changeTypes,
      });
    }

    if (moveLocked || graphBusy || isLayoutLocked()) {
      changes = changes.filter(
        (change) =>
          change.type === "select" ||
          change.type === "dimensions",
      );
    }
    setNodes((currentNodes) => {
      const processingStartedAt = performance.now();

      const memberIdsCountForDiagnostics =
        activeBranch?.nodeIds.size ??
        activeManualGroup?.nodeIds.size ??
        1;

      try {
        const memberIds =
          activeBranch?.nodeIds ?? activeManualGroup?.nodeIds;

        if (!memberIds) {
          return applyNodeChanges(changes, currentNodes);
        }

        const initiatorChange = changes.find(
          (change) =>
            change.type === "position" &&
            change.position !== undefined &&
            memberIds.has(change.id),
        );

        if (
          !initiatorChange ||
          initiatorChange.type !== "position" ||
          !initiatorChange.position
        ) {
          return applyNodeChanges(changes, currentNodes);
        }

        const initiator = currentNodes.find(
          (node) => node.id === initiatorChange.id,
        );

        if (!initiator) {
          return applyNodeChanges(changes, currentNodes);
        }

        const dx = initiatorChange.position.x - initiator.position.x;
        const dy = initiatorChange.position.y - initiator.position.y;

        const originalNodes = new Map(
          currentNodes.map((node) => [node.id, node]),
        );

        const updatedNodes = applyNodeChanges(changes, currentNodes);

        const baselineNodes = updatedNodes.map((node) => {
          const original = originalNodes.get(node.id);

          return memberIds.has(node.id) && original
            ? { ...node, position: original.position }
            : node;
        });

      return translateMembers(baselineNodes, memberIds, dx, dy);
        } finally {
          diagnostics?.record({
            kind: "movement",
            atMs: processingStartedAt,
            durationMs: performance.now() - processingStartedAt,
            nodeCount: currentNodes.length,
            movedCount: memberIdsCountForDiagnostics,
          });
        }
      });
    },
    [activeBranch, activeManualGroup, setNodes, isLayoutLocked, annotationMode, moveLocked, graphBusy, nodes.length],
  );

  const visibleBranchCount = activeBranch
    ? nodes.filter(
        (node) => activeBranch.nodeIds.has(node.id) && !node.hidden,
      ).length
    : 0;

  const { cards, lines } = useMemo(() => mapPresentation(
    displayedNodes, edges, trace, activeBranch ?? activeManualGroup,
    graphBusy || moveLocked || layout.locked || !!deleteState.target, annotationMode,
  ), [displayedNodes, edges, trace, activeBranch, activeManualGroup, graphBusy, moveLocked, layout.locked, deleteState.target, annotationMode]);

  function handleSelectBranch() {
    if (annotationMode) return;
    if (!selectedNodeForEdit || activeManualGroup) {
      return;
    }

    const nodeIds = new Set(
      findBranchNodeIds(
        graphData,
        selectedNodeForEdit.data.originalId,
      ).map((id) => `n-${id}`),
    );

    if (nodeIds.size === 0) {
      return;
    }

    setBranchSelection({
      graph: graphData,
      anchorId: selectedNodeForEdit.id,
      nodeIds,
    });
  }

  const [metrics, setMetrics] = useState<ReactFlowMetrics>({
    adapterMs: 0,
    initializationMs: 0,
    firstRenderMs: null,
    layoutMs: null,
  });

  const [actionMessage, setActionMessage] = useState("");

  const [availableNodeTypes, setAvailableNodeTypes] = useState<NodeType[]>([]);
  const [availableEdgeTypes, setAvailableEdgeTypes] = useState<EdgeType[]>([]);

  const resetHighlighting = useCallback(() => {
    ordinaryTarget.current = null;
    setConnectionId(null);
    setBranchSelection(null);
    setNodes(clearNodeHighlights);
    setEdges(clearEdgeHighlights);

    setSelectedElement("None");
    setSelectedNodeForEdit(null);

    setActionMessage("");
  }, [setEdges, setNodes]);

  const handleNodeClick = useCallback(
    (selectedNode: ReactFlowNode, event?: Pick<MouseEvent, "ctrlKey" | "metaKey" | "preventDefault">) => {
      if (annotationMode || isLayoutLocked()) return;
      if (event && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();

        if (branchSelection?.graph === graphData) {
          return;
        }

        setManualGroup((currentGroup) =>
          toggleGroupMember(currentGroup, selectedNode.id),
        );

        return;
      }
      if (
        branchSelection?.graph === graphData &&
        selectedNode.id === branchSelection.anchorId
      ) {
        return;
      }

      setBranchSelection(null);

      setNodes(current => current.map(node => ({ ...node, selected: node.id === selectedNode.id })));
      setEdges(clearEdgeHighlights);

      setConnectionId(null);
      ordinaryTarget.current = selectedNode.id;
      setSelectedNodeForEdit(selectedNode);

      setSelectedElement(`Node: ${String(selectedNode.data.label)}`);
    },
    [graphData, branchSelection, setEdges, setNodes, annotationMode, isLayoutLocked],
  );

  const handleEdgeClick = useCallback(
    (selectedEdge: ReactFlowEdge) => {
      if (annotationMode || isLayoutLocked()) return;
      setBranchSelection(null);

      setSelectedNodeForEdit(null);
      ordinaryTarget.current = selectedEdge.id;

      setNodes(clearNodeHighlights);
      setEdges(current => current.map(edge => ({ ...edge, selected: edge.id === selectedEdge.id })));
      setSelectedElement(`Edge: ${String(selectedEdge.label)}`);
    },
    [setEdges, setNodes, annotationMode, isLayoutLocked],
  );

  const reopen = useRef<number | undefined>(undefined);
  const reopenEdge = useRef<number | null>(null);

  const deleteContext = useRef({ graphData, layout, onGraphChanged, annotationMode, panel, returning:nav.returning });
  useLayoutEffect(() => { deleteContext.current = { graphData, layout, onGraphChanged, annotationMode, panel, returning:nav.returning }; });
  const [deletion] = useState(() => createGraphDeletionController({
    graph: () => deleteContext.current.graphData,
    available: () => !deleteContext.current.annotationMode && !deleteContext.current.layout.blocked && !deleteContext.current.layout.isLocked(),
    remove: target => target.kind === "node" ? deleteNode(target.id) : deleteEdge(target.id),
    refresh: () => deleteContext.current.onGraphChanged(),
    onBusy: (busy, target) => target.kind === "node" ? setIsDeletingNode(busy) : setIsDeletingEdge(busy),
    onState: setDeleteState,
    onMessage: setActionMessage,
    onDeleted: target => {
      if (target.kind === "edge") setSession(null);
      if (target.kind === "node") refreshPlan();
      setConnectionId(null);
      if (deleteContext.current.returning) deleteContext.current.panel.openSearch(undefined,false);
      else deleteContext.current.panel.closeWithoutFocus();
      ordinaryTarget.current = null;
      setSelectedNodeForEdit(null);

      setSelectedElement("None");
      const id = `${target.kind === "node" ? "n" : "e"}-${target.id}`;
      if (target.kind === "node") setNodes(nodes => nodes.map(node => node.id === id ? { ...node, selected: false } : node));
      else setEdges(edges => edges.map(edge => edge.id === id ? { ...edge, selected: false } : edge));
    },
  }));

  const item = selectedNodeForEdit && graphData.nodes.find(node => node.id === selectedNodeForEdit.data.originalId);
  const connectionDetail = graphData.edges.find(edge => edge.id === connectionId);
  const editing = !!session?.original;
  function replaceForm(next: () => void, keep?: () => void) {
    if (!editor.current) return next();
    editor.current.guard(() => {
      setSession(null);
      panel.closeWithoutFocus();
      next();
    }, keep);
  }
  function focusForm(key: "createNode" | "createEdge", invoker?: HTMLElement, type?: string) {
    const trigger = invoker ?? document.activeElement?.closest<HTMLElement>(".dock button, .react-flow__node")
      ?? document.querySelector<HTMLElement>(".react-flow-container") ?? undefined;
    const connection = key === "createEdge";
    if (session && !editing && session.connection === connection) {
      editor.current?.focus();
      return;
    }
    replaceForm(() => {
      nav.setReturning(false);
      setSession({connection, type, from: connection && panel.context === "details" ? item ?? undefined : undefined});
      if (panel.context) resetHighlighting();
      setEditorStatus("");
      if (connection) panel.openCreateEdge(trigger, false);
      else panel.openCreateNode(trigger, false);
    });
  }
  function editRecord(original: NonNullable<Session["original"]>) {
    if (session || annotationMode || layout.blocked || layout.isLocked()) return;
    const connection = "source" in original;
    setConnectionId(connection ? original.id : null);
    setSession({connection, original});
    panel.edit();
  }
  function finishEditor(id?: number, saved?: boolean) {
    setSession(null);
    if (saved) setEditorStatus("Saved across all layouts");
    if (session?.connection && session.original) {
      const edge = edges.find(e => e.data?.originalId === session.original?.id);
      if (edge) handleEdgeClick(edge);
      if (saved) reopenEdge.current = session.original.id;
      setConnectionId(session.original.id);
      panel.openDetails();
      return;
    }
    if (id && saved) reopen.current = id;
    resetHighlighting();
    const node = id && nodes.find(n => n.data.originalId === id);
    if (node) {
      handleNodeClick(node);
      panel.openDetails(document.querySelector<HTMLElement>(".react-flow-container")!);
    } else panel.close();
  }
  async function refreshEditor(newId?: number) {
    if (newId) {
      const point = await layout.createdPosition(newId);
      placement.current = point;
      refreshPlan();
    }
    await onGraphChanged();
  }
  function pickEndpoint(id: number) {
    const record = graphData.nodes.find(n=>n.id===id);
    return record && editor.current?.pick(record);
  }

  const onCameraMoveEnd = usePanelCamera(instanceRef, camera.ready,
    panel.open && panel.context && item ? selectedNodeForEdit.id : null, camera.moved,
    panel.open && annotationSelect ? area?.id ?? null : null,
    annotationMode && (annotationWorkspace.gestureActive || !!annotationWorkspace.editor || annotationLocked));

  function closePanel() {
    if (annotationMode && !annotationWorkspace.editor) annotationWorkspace.cancel();
    if (session) { editor.current?.cancel(); return; }
    if (panel.context || selectionOpen) resetHighlighting();
    if (selectionOpen) setManualGroup(null);
    nav.setReturning(false);
    panel.close();
  }

  function openConnection(id: string, invoker?: HTMLElement) {
    const edge = edges.find(candidate => candidate.id === id);
    if (!edge || annotationMode || isLayoutLocked()) return;
    const original = graphData.edges.find(e=>e.id===edge.data?.originalId);
    if (!original || (paused && visibility.hiddenEdges.has(original.id)) || (session?.connection && session.original?.id === original.id)) return;
    replaceForm(() => {
      setManualGroup(null);
      handleEdgeClick(edge);
      setConnectionId(original.id);
      panel.openDetails(invoker);
    });
  }

  function editSelection() {
    const selected = ordinaryDeleteIdentity(nodes, edges, Boolean(activeManualGroup || activeBranch), ordinaryTarget.current);
    if (!selected) return;
    const records = selected.kind === "edge" ? graphData.edges : graphData.nodes;
    const record = records.find(candidate => candidate.id === selected.id);
    if (record) editRecord(record);
  }

  function selectCard(node: ReactFlowNode, target: HTMLElement, event: Pick<MouseEvent, "ctrlKey" | "metaKey" | "preventDefault">) {
    if (annotationMode || isLayoutLocked() || graphBusy) return;
    if (exploring && nav.view.kind==="path") {
      const record = graphData.nodes.find(n=>n.id===node.data.originalId);
      resetHighlighting();
      if (record) nav.choose(record);
      return;
    }
    if (paused && visibility.hiddenNodes.has(node.data.originalId)) return;
    if (event.ctrlKey || event.metaKey || (!session && group?.nodeIds.has(node.id))) {
      if (!session && !activeBranch && (event.ctrlKey || event.metaKey)) {
        setShowSelection(true);
        panel.openSearch(undefined,false);
      }
      if (event.ctrlKey || event.metaKey) handleNodeClick(node, event);
    } else if (session?.connection && pickEndpoint(node.data.originalId)) {
      return;
    } else if (session?.connection || session?.original?.id !== node.data.originalId) {
      replaceForm(() => {
        setManualGroup(null);
        handleNodeClick(node);
        panel.openDetails(target);
      });
    }
  }

  function explore(view:typeof nav.view, button?:HTMLElement) {
    setShowSelection(false);
    if (view.kind!=="search" || !group) {
      resetHighlighting();
      setManualGroup(null);
    }
    nav.change(view);
    nav.setReturning(false);
    panel.openSearch(button,view.kind==="search");
    if (view.kind==="path") requestAnimationFrame(()=>document.querySelector<HTMLInputElement>(".explore [data-end=from]")?.focus());
  }
  function openPaths(button?: HTMLElement) {
    const edge = panel.context==="details" ? connectionDetail : undefined;
    const from = edge?.source ?? item?.id;
    explore({kind:"path",active:"from",from:endpoint(graphData.nodes.find(n=>n.id===from)),
      to:endpoint(graphData.nodes.find(n=>n.id===edge?.target))},button);
  }
  function showItem(id:number) {
    const node = nodes.find(n=>n.data.originalId===id);
    if (!node || isLayoutLocked()) return;
    handleNodeClick(node);
    panel.openDetails(document.querySelector<HTMLElement>(".react-flow-container")!);
    fitItems([id]);
  }
  function showConnection(id:number) {
    const edge = graphData.edges.find(e=>e.id===id);
    if (!edge) return;
    openConnection("e-"+id);
    fitItems([edge.source,edge.target]);
  }
  const back = nav.returning && <button className="back-results" onClick={()=>{
    resetHighlighting();
    panel.openSearch(undefined,false);
  }}>← {nav.view.kind==="dense"?"Back":"Back to results"}</button>;
  const searching = nav.view.kind==="search" || nav.view.kind==="free";
  const title = { search:"Search map", free:"Unconnected items", path:"Find a path", roots:"Paths to start", dense:"Dense area" }[nav.view.kind];

  const visible = activeBranch ? visibleBranchCount : visibleManualCount;
  const hidden = nodes.filter(n=>n.hidden).length;
  const movementBlocked = moveLocked || layout.blocked || annotationMode;
  function arrange(action:Arrangement) {
    if (!group || !visible || movementBlocked || layout.isLocked()) return;
    const result = arrangeSelection(rawNodes,group.nodeIds,action);
    if (result.message) { setEditorStatus(result.message); return; }
    if (result.nodes===rawNodes) return;
    layout.history.describe(action.startsWith("Align") || action.startsWith("Distribute") ?
      action.toLowerCase() : "arrange selection");
    setNodes(result.nodes);
    setEditorStatus("");
  }
  const move = movementBlocked ? undefined : (source:number,target:number) => {
    if (layout.isLocked() || !graphData.edges.some(e=>e.source===source && e.target===target)) return;
    const result = moveCloser(rawNodes,source,target);
    if (result.message) { setEditorStatus(result.message); return; }
    if (result.nodes===rawNodes) return;
    layout.history.describe("move closer");
    setNodes(result.nodes);
    setEditorStatus("");
  };
  const arrangeDialog = useRef<HTMLDialogElement>(null);
  const requestedLayout = useRef<LayoutName>("grid");
  const runLayout = useCallback((layoutName: LayoutName, confirmed = false) => {
    if (movementBlocked || layout.isLocked() || !rawNodes.length) return;
    if (!confirmed) {
      requestedLayout.current = layoutName;
      arrangeDialog.current?.showModal();
      return;
    }
    layout.history.describe("arrange entire map");
    const layoutStartedAt = performance.now();

    currentLayoutRef.current = layoutName;

    const positionedNodes = positionNodes(rawNodes, rawEdges, layoutName);

    setNodes(positionedNodes);

    setMetrics((current) => ({
      ...current,
      layoutMs: performance.now() - layoutStartedAt,
    }));

    fitItems(nodes.filter(n=>!n.hidden).map(n=>n.data.originalId));
  }, [movementBlocked, layout, rawNodes, rawEdges, setNodes, setMetrics, fitItems, nodes]);

  useLayoutEffect(() => registerWorkspace({
    dirty: layout.dirty,
    annotationCount: annotations.length,
    layoutName: layout.active?.name ?? "current layout",
    leaveEditor: session ? replaceForm : undefined,
    busy: layout.blocked || layout.locked || Boolean(annotationWorkspace.editor) || annotationWorkspace.gestureActive,
    save: () => layout.save(),
    preserve: () => layout.preserveRecovery(),
    stopRecovery: layout.stopRecovery,
  }));

  const commands = useWorkspaceCommands({
    annotationMode, nodeLimitReason: nodeLimitReached ? `Free allows up to ${nodeLimit} items.` : undefined, blocked: layout.blocked, locked: layout.locked, dirty: layout.dirty && !layout.initialSaveBlocked && !layout.conflict, saveProtected: Boolean(annotationWorkspace.editor), ready: flowReady && layout.startupReady,
  }, {
    save: () => {
      if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]') ||
          annotationWorkspace.editor) {
        setActionMessage("Finish or cancel the current operation first."); return;
      }
      return layout.save();
    }, focusForm, arrange: name => runLayout(name), reset: () => {
      setManualGroup(null);
      nav.highlight([]);
      nav.setReturning(false);
      if (!session && (panel.context || (exploring && nav.view.kind!=="search"))) panel.close();
      resetHighlighting();
    },
    fit: () => fitItems(nodes.filter(n=>!n.hidden).map(n=>n.data.originalId)),
  });

  useGraphShortcuts({
    workspaceMode: annotationWorkspace.mode,
    annotationGesture: annotationWorkspace.gestureActive,
    annotationEditing: Boolean(annotationWorkspace.editor),
    busy: layout.blocked || layout.isLocked(),
    form: !!session,
    notice: () => setEditorStatus("Finish the current operation before saving the layout."),
    fallback: event => { if (!moveLocked) groupKeyHandler.current(event); },
    run: action => {
      if (action === "saveLayout") {
        commands.save.run();
      } else if (action === "createNode" || action === "createEdge") {
        commands[action].run();
      } else if (action === "cancelAnnotation") {
        annotationWorkspace.escape();
      } else if (action === "editElement") {
        editSelection();
      } else if (action === "deleteElement" && annotationMode) {
        annotationWorkspace.requestDelete();
      } else if (action === "deleteElement") {
        const target = ordinaryDeleteIdentity(nodes, edges, Boolean(activeManualGroup || activeBranch), ordinaryTarget.current);
        if (target) deletion.open(target);
      }
    },
  });

  useEffect(() => {
    const controller = new AbortController();

    void Promise.all([
      fetchNodeTypes(controller.signal),
      fetchEdgeTypes(controller.signal),
    ])
      .then(([nodeTypes, edgeTypes]) => {
        setAvailableNodeTypes(nodeTypes);
        setAvailableEdgeTypes(edgeTypes);
      })
      .catch((loadError) => {
        if (
          loadError instanceof DOMException &&
          loadError.name === "AbortError"
        ) {
          return;
        }

        setActionMessage(
          loadError instanceof Error
            ? loadError.message
            : "Failed to load graph types",
        );
      });

    return () => controller.abort();
  }, [reloadTypes]);

  useEffect(() => {
    const adapterStartedAt = performance.now();
    const elements = toReactFlowElements(graphData);
    const adapterMs = performance.now() - adapterStartedAt;

    const initializationStartedAt = performance.now();
    const renderStartedAt = performance.now();

    const added = placement.current;
    if (added && graphData.nodes.some(n=>n.id===added.node_id)) {
      placement.current = null;
      const flow = instanceRef.current;
      if (flow) {
        const zoom = flow.getZoom();
        const panelLeft = document.querySelector(".workspace-panel:not([hidden])")?.getBoundingClientRect().left;
        const width = graphData.nodes.length === 1 ? innerWidth : panelLeft ?? innerWidth;
        void flow.setViewport({zoom, x:width/2-(added.x+70)*zoom, y:innerHeight/2-(added.y+29.5)*zoom});
      }
    }
    setNodes((currentNodes) => {
      // Initial load: apply the selected automatic layout.
      if (!added && currentNodes.length === 0) {
        return positionNodes(
          elements.nodes,
          elements.edges,
          currentLayoutRef.current,
        );
      }

      const previousById = new Map(
        currentNodes.map((node) => [node.id, node]),
      );

      const newNodes = elements.nodes.filter(
        (node) => !previousById.has(node.id),
      );

      // Place new nodes to the right without rearranging existing ones.
      const rightEdge = Math.max(
        ...currentNodes.map(
          (node) =>
            node.position.x +
            (node.measured?.width ?? NODE_WIDTH),
        ),
      );

      const topEdge = Math.min(
        ...currentNodes.map((node) => node.position.y),
      );

      const newPositions = new Map(
        newNodes.map((node, index) => [
          node.id,
          {
            x: rightEdge + 100 + (index % 4) * 220,
            y: topEdge + Math.floor(index / 4) * 120,
          },
        ]),
      );

      return elements.nodes.map((node) => {
        const previous = previousById.get(node.id);

        return {
          ...node,
          position:
            previous?.position ??
            (added?.node_id === node.data.originalId ? {x:added.x,y:added.y} : undefined) ??
            newPositions.get(node.id) ??
            node.position,
        };
      });
    });

    const existingNodeIds = new Set(
      elements.nodes.map((node) => node.id),
    );

    setManualGroup((currentGroup) =>
      reconcileGroup(currentGroup, existingNodeIds),
    );

    ordinaryTarget.current = null;
    const restoredEdge = reopenEdge.current;
    reopenEdge.current = null;
    if (restoredEdge !== null) ordinaryTarget.current = "e-" + restoredEdge;
    setEdges(restoredEdge === null ? elements.edges :
      elements.edges.map(edge => ({...edge, selected:edge.data?.originalId === restoredEdge})));

    setSelectedElement("None");
    const selected = elements.nodes.find(node=>node.data.originalId===reopen.current);
    reopen.current = undefined;
    setSelectedNodeForEdit(selected ?? null);
    if (selected) {
      ordinaryTarget.current = selected.id;
      setNodes(previous=>previous.map(n=>({...n, selected:n.id===selected.id})));
    }


    setMetrics({
      adapterMs,
      initializationMs: performance.now() - initializationStartedAt,
      firstRenderMs: null,
      layoutMs: null,
    });

    let secondFrame: number | null = null;

    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        setMetrics((current) => ({
          ...current,
          firstRenderMs: performance.now() - renderStartedAt,
        }));
      });
    });

    return () => {
      cancelAnimationFrame(firstFrame);

      if (secondFrame !== null) {
        cancelAnimationFrame(secondFrame);
      }
    };
  }, [graphData, setEdges, setNodes]);

  function handleDeleteNode() {
    if (annotationMode) return;
    if (selectedNodeForEdit) deletion.open({ kind: "node", id: selectedNodeForEdit.data.originalId });
  }

return (
  <LayoutControls layout={layout} saveCommand={commands.save}>
    {surface => <ApplicationShell bar={<ApplicationBar
      layout={layout} selectionMenu={group ? [
        {id:"selection",kind:"header",label:"Arrange selection · "+group.nodeIds.size+" items"},
        ...patterns.map(name=>({id:"local-"+name,label:name,disabled:movementBlocked || !visible || group.nodeIds.size<2,run:()=>arrange(name)})),
        ...alignments.map(([label,tip])=>({
          id:"local-"+label, label, tip, icon:<Icon name={label}/>,
          disabled:movementBlocked || !visible || group.nodeIds.size<2, run:()=>arrange(label),
        })),
      ] : []}
      emptyMap={graphData.nodes.length===0} profileName={profileName} dirty={layout.dirty} moveLocked={moveLocked}
      toggleMove={() => setMoveLocked(value => !value)} paths={openPaths}
      closePanel={closePanel} showUnconnected={()=>explore({kind:"free"})}
      search={button=>explore({kind:"search"},button)} filters={visibility} filter={nav.filterFromHeader} paused={paused}
      summary={visibility.summary} dense={()=>{
        const positions = new Map(nodes.map(n=>[n.data.originalId,n.position.y]));
        const distance = (id:number)=>Math.abs((positions.get(id) ?? 0)-(positions.get(nav.dense[0]?.source) ?? 0));
        const first = [...nav.dense].sort((a,b)=>distance(a.target)-distance(b.target))[0];
        explore({kind:"dense",index:Math.max(0,nav.dense.indexOf(first))});
      }}
      layoutName={layout.active?.name ?? (layout.dirty ? "Unsaved initial layout" : "Main")} status={surface.status}
      layoutItems={surface.items} save={commands.save} commands={{...commands,
        ...((movementBlocked || !nodes.length) ? {
          grid:{...commands.grid,enabled:false}, circle:{...commands.circle,enabled:false}, dagre:{...commands.dagre,enabled:false},
        } : {}), fit:{...commands.fit,enabled:commands.fit.enabled && hidden<nodes.length},
      }}
      workspace={annotationWorkspace} modeLocked={annotationLocked}
      menuBlocked={graphBusy || surface.dialogOpen || Boolean(deleteState.target) || Boolean(annotationWorkspace.deleteTarget) ||
        Boolean(annotationWorkspace.editor) || annotationWorkspace.gestureActive || Boolean(selectionRectangle) ||
        nodes.some(node => node.dragging) || layout.phase === "recovery"}
      panel={panel} replaceForm={replaceForm} exportDiagnostics={diagnosticsRef.current ? exportDiagnostics : undefined}
    />}>
  <section className="react-flow-panel" onKeyDown={event => {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.target instanceof Element &&
        event.target.closest('dialog, [role="dialog"], [aria-expanded="true"]')) return;
    if (annotationSelect && !layout.blocked && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey &&
        (event.code === "KeyC" || event.code === "KeyV") && !isEditableTarget(event.target) &&
        event.target instanceof Element && event.target.closest(".workspace-annotation, .annotation-controls") &&
        !document.querySelector('dialog[open], [aria-modal="true"]') && !window.getSelection()?.toString()) {
      if (event.repeat || annotationWorkspace.clipboardCommand(event.code === "KeyC" ? "copy" : "paste")) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    if (event.key === "Escape" && panel.open && !annotationMode) {
      event.preventDefault();
      closePanel();
    }
    if (event.key === "Enter" && event.target instanceof Element && event.target.matches(".inspector")) {
      event.preventDefault();
      editSelection();
    }
  }}>
    <dialog className="layout-dialog" ref={arrangeDialog} aria-labelledby="arrange-all">
      <h2 id="arrange-all">Arrange all {nodes.length} {nodes.length===1 ? "item" : "items"} in this layout?</h2>
      <p>This will move all items{hidden ? ", including "+hidden+" hidden by filters" : ""}.
        The result may differ from your current arrangement. You can undo it within three steps before saving or arrange smaller groups instead.</p>
      <div className="layout-dialog-actions">
        <button onClick={()=>arrangeDialog.current?.close()}>Cancel</button>
        <button className="mw-action-primary" onClick={()=>{arrangeDialog.current?.close(); runLayout(requestedLayout.current,true)}}>Arrange entire map</button>
      </div>
    </dialog>
    <LayoutMessages layout={layout} open={surface.open} save={commands.save} onRefreshGraph={refreshGraphForLayout} />
    {group && !selectionOpen && !annotationMode && <button className="selection-return" onClick={()=>replaceForm(()=>{
      setShowSelection(true); panel.openSearch(undefined,false);
    })}>{group.nodeIds.size} selected · {visible} visible · {group.nodeIds.size-visible} hidden</button>}
    {moveLocked && <button className="move-lock" onClick={() => setMoveLocked(false)}><Icon name="lock"/>Unlock movement</button>}
    {!panel.open && <div className="map-count">{visibility.summary}</div>}
    <GraphDeleteDialog state={deleteState} onCancel={deletion.cancel}
      onReview={()=>{
        const target = deleteState.target;
        const node = nodes.find(n=>n.data.originalId===target?.id);
        deletion.cancel();
        if (!node) return;
        handleNodeClick(node);
        panel.openDetails(document.querySelector<HTMLElement>(".react-flow-container")!);
        requestAnimationFrame(()=>document.querySelector<HTMLElement>(".inspector .connection")?.focus());
      }}
      onConfirm={() => void deletion.confirm()} onRetry={() => void deletion.retryRefresh()} />
    <AnnotationDeleteDialog workspace={annotationWorkspace} locked={annotationLocked} />
    {editorStatus && <div role="status" className="editor-status">{editorStatus}</div>}
    <WorkspacePanel open={panel.open} mode={panel.mode} view={panel.view} onClose={closePanel} editing={editing}
      inspector={session ? <></> : selectionOpen ? <SelectionPanel
        items={graphData.nodes.filter(n=>group.nodeIds.has("n-"+n.id) && !visibility.hiddenNodes.has(n.id))}
        focus={id=>fitItems([id])} count={group.nodeIds.size} visible={visible}
        blocked={movementBlocked || !visible} clear={closePanel} arrange={arrange}
        fit={()=>fitItems(nodes.filter(n=>!n.hidden && group.nodeIds.has(n.id)).map(n=>n.data.originalId))}
        showAll={()=>nav.filter({item:"",connection:""})} convert={activeBranch ? ()=>{
          setManualGroup({nodeIds:new Set(activeBranch.nodeIds)});
          setBranchSelection(null);
        } : undefined}/> : panel.context === "details" && connectionDetail ?
        <ConnectionDetails move={move} graph={graphData} edge={connectionDetail}
          hiddenEdges={visibility.hiddenEdges} navigate={showConnection}
          close={closePanel} edit={()=>editRecord(connectionDetail)}
          back={back} paths={()=>openPaths()} select={showItem}
          remove={()=>deletion.open({kind:"edge",id:connectionDetail.id})}/>
        : panel.context === "details" && item && <ItemDetails key={item.id} graph={graphData} item={item}
        hiddenEdges={new Set(edges.filter(e=>e.hidden).map(e=>e.data?.originalId))}
        close={closePanel} edit={()=>editRecord(item)} remove={handleDeleteNode}
        connect={() => {
          if (!commands.createEdge.enabled) return;

          commands.createEdge.run();
        }}
        back={back} selectEdge={id => {
          if (visibility.hiddenEdges.has(id)) nav.filter({item:"",connection:""});
          showConnection(id);
        }}
        branch={() => { nav.change({kind:"search"}); nav.setReturning(false); handleSelectBranch(); setShowSelection(true); panel.openSearch(undefined, false); }}
        paths={() => explore({kind:"roots",target:item.id})} />}
      header={session && <GraphEditor move={move} key={String(session.connection) + "-" + (session.original?.id ?? "new")}
          session={session} ref={editor}
          graph={graphData} items={availableNodeTypes} connections={availableEdgeTypes}
          reloadTypes={()=>setReloadTypes(n=>n+1)} limit={nodeLimitReached}
          busy={graphBusy || layout.locked} setBusy={setWriting} refresh={refreshEditor}
          placement={layout.active && nodes.length ? {layout_id:layout.active.id,
            rightmost_x:Math.max(...nodes.map(n=>n.position.x))} : undefined}
          finish={finishEditor}/>}

      bodies={{
        annotations: <div className="annotation-panel"
          onFocusCapture={e=>setMetadataEditing(!!e.target.closest("[data-annotation-metadata]"))}
          onBlurCapture={()=>setMetadataEditing(false)}><AnnotationControls annotations={annotations} workspace={annotationWorkspace} locked={annotationLocked}
          focus={focusAnnotation} close={closePanel} count={members.size} hidden={hiddenMembers}
          moveLocked={moveLocked} showAll={()=>nav.filter({item:"",connection:""})}
          planCeiling={annotationCeiling} dragMode={annotationDragMode} onDragModeChange={setAnnotationDragMode} /></div>,
        "create-node": null, "create-edge": null,
      search: <div className="inspector explore">
        <div className="inspector-top"><Icon name={searching?"search":"route"}/>{title}
          <button aria-label="Close" onClick={closePanel}><Icon name="close"/></button>
        </div>
        <div className="inspector-body exploration-body" hidden={!searching}>
          <GraphSearchPanel graph={graphData} highlight={nav.highlight} visibility={visibility} filter={nav.filter} fit={fitItems}
            free={nav.view.kind==="free"?nav.free:undefined} showFree={free=>explore({kind:free?"free":"search"})}
            restore={exploring && nav.returning && searching}
            onSelect={result=>{
              nav.setReturning(true);
              setManualGroup(null);
              if (result.kind==="node") showItem(result.id);
              else showConnection(result.id);
            }}/>
          {actionMessage && <small role="status">{actionMessage}</small>}
        </div>
        {!searching && exploring && <div className="inspector-body exploration-body graph-editor">
          <PathPanel close={closePanel} nav={nav} item={id=>{nav.setReturning(nav.view.kind==="dense");showItem(id)}}/>
        </div>}
      </div>,
      }} />

    <div className="react-flow-workspace">
      {layout.startupReady && !graphData.nodes.length && !annotations.length && !annotationMode && !panel.open && <div className="first-run-hint">
        <h2>Start with a person, a place or a moment.</h2>
        <p>You can add connections later.</p>
        <button disabled={!commands.createNode.enabled} onClick={e=>focusForm("createNode",e.currentTarget)}>
          <Icon name="plus"/>Add item
        </button>{__GUEST_DEMO__ && !inDemo && <DemoLink/>}<br/>
        {["person","place","event"].map(type=><button key={type} disabled={!commands.createNode.enabled}
          onClick={e=>focusForm("createNode",e.currentTarget,type)}><Icon name={type}/>Add {type==="event"?"an":"a"} {type}</button>)}
      </div>}

      {diagnosticsRef.current && <div className="react-flow-metrics">
        <span>Adapter: {metrics.adapterMs.toFixed(2)} ms</span>

        <span>Initialization: {metrics.initializationMs.toFixed(2)} ms</span>

        <span>
          First render:{" "}
          {metrics.firstRenderMs === null
            ? "—"
            : `${metrics.firstRenderMs.toFixed(2)} ms`}
        </span>

        <span>
          Layout:{" "}
          {metrics.layoutMs === null
            ? "—"
            : `${metrics.layoutMs.toFixed(2)} ms`}
        </span>

        <span>Selected: {annotationMode ? "None" : selectedElement}</span>
      </div>}

      {!layout.startupReady ? (
        <div
          className="react-flow-container"
          role="status"
          aria-live="polite"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
        {layout.phase === "recovery" && layout.recoveryOffer ? (
          <div className="recovery-offer">
            <h3>Unsaved layout recovery found</h3>

            <p>{layout.active?.name ?? "Initial layout"} · {new Date(layout.recoveryOffer.savedAt).toLocaleString()}</p>
            <p>Restore positions and annotations or keep the saved layout.</p>

            <div
              style={{
                display: "flex",
                gap: 12,
                justifyContent: "center",
              }}
            >
              <button className="mw-action-primary"
                type="button"
                disabled={layout.recoveryBusy}
                onClick={layout.restoreRecovery}
              >
                Restore
              </button>

              <button
                type="button"
                disabled={layout.recoveryBusy}
                onClick={() => void layout.discardRecovery()}
              >
                {layout.recoveryBusy ? "Discarding…" : "Discard"}
              </button>
            </div>

            {layout.error && (
              <p className="error" role="alert">
                {layout.error}
              </p>
            )}
          </div>
        ) : layout.phase === "load-error" ? (
          "Graph layout could not be loaded. Use Retry loading layout."
        ) : (
          "Loading graph and layout…"
        )}
        </div>
      ) : (

      <div
        className={`react-flow-container workspace-${annotationWorkspace.mode}`}
        data-annotation-tool={annotationWorkspace.tool}
        data-annotation-pan={annotationPan || undefined}
        style={{ position: "relative", visibility: camera.ready ? "visible" : "hidden" }}
        tabIndex={0}
        onKeyDownCapture={event => {
          if ((moveLocked || graphBusy) && event.key.startsWith("Arrow") && !annotationMode) {
            event.stopPropagation();
            return;
          }
          if (event.key !== "Enter" || annotationMode || isLayoutLocked() || event.metaKey || event.ctrlKey) return;
          const target = (event.target as Element).closest<HTMLElement>(".react-flow__node, .react-flow__edge");
          if (!target) return;
          event.preventDefault();
          event.stopPropagation();
          const node = nodes.find(candidate => candidate.id === target.dataset.id);
          if (node) selectCard(node, target, event); else if (target.dataset.id) openConnection(target.dataset.id, target);
        }}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey ||
              document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) return;
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter" && armed) {
            annotationWorkspace.arm(null);
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          const step = event.shiftKey ? 50 : 10;
          const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
          const delta = direction[event.key as keyof typeof direction];
          if (delta && annotationWorkspace.moveSelectedShape(delta[0] * step, delta[1] * step, armed && canMoveArea ? members : undefined)) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        onPointerDownCapture={(event) => {
          dragged.current = false;
          selectClick.current = false;
          const target = event.target instanceof Element ? event.target : null;
          if (annotationMode && annotationWorkspace.editor) {
            if (target?.closest("[data-annotation-editor]")) return;
            if (!target?.closest(".react-flow__controls, .react-flow__panel, button, input, textarea, select, a") &&
                event.button === 0 && event.isPrimary !== false) {
              // Finish editing before focus shifts so this click does not clear the text selection.
              event.preventDefault();
              event.stopPropagation();
              if (annotationWorkspace.commitText()) event.currentTarget.focus({ preventScroll: true });
              return;
            }
          }
          if (!target?.closest("button, input, textarea, select, a")) event.currentTarget.focus();
          if (annotationMode) {
            if (target?.closest(".react-flow__controls, .react-flow__panel, button, input, textarea, select, a")) return;
            const hit = target?.closest<HTMLElement>("[data-annotation-id]");
            const handle = hit?.dataset.annotationResize as ResizeHandle | undefined;
            if (annotationSelect && event.button === 0 && event.isPrimary !== false) {
              if (event.altKey) {
                event.preventDefault(); event.stopPropagation();
                annotationWorkspace.selectAt(hit?.dataset.annotationId, annotationHits(event.clientX,event.clientY));
                return;
              }
              if (armed && !handle && !annotationSpace && hit?.dataset.annotationId === area?.id && canMoveArea) {
                annotationWorkspace.begin(event, area?.id, undefined, undefined, members);
                return;
              }
              if (armed) annotationWorkspace.arm(null);
              if (annotationDragMode === "move" && annotationSpace) return;
              if (annotationDragMode === "pan" && !annotationSpace && (!handle || event.altKey)) {
                selectClick.current = true;
                return;
              }
              if (annotationDragMode === "pan" && annotationSpace && (!handle || event.altKey)) {
                const selected = annotationWorkspace.selectedId;
                if (selected) annotationWorkspace.begin(event, selected);
                else { event.preventDefault(); event.stopPropagation(); }
                return;
              }
            }
            const hitIds = event.altKey && annotationWorkspace.tool === "select"
              ? annotationHits(event.clientX, event.clientY) : undefined;
            annotationWorkspace.begin(event, hit?.dataset.annotationId, handle, hitIds);
            return;
          }
          handleRectanglePointerDown(event);
        }}
        onClickCapture={(event) => {
          if (!selectClick.current) return;
          selectClick.current = false;
          const hit = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-annotation-id]") : null;
          annotationWorkspace.selectAt(hit?.dataset.annotationId,
            event.altKey ? annotationHits(event.clientX, event.clientY) : undefined);
        }}
        onDoubleClickCapture={(event) => {
          // Rapid Alt-clicks cycle overlaps; they must not enter a Text editor.
          if (annotationMode && (event.altKey || annotationSpace)) {
            event.preventDefault(); event.stopPropagation(); return;
          }
          // Captured pointer-up events can retarget a double-click to the canvas.
          if (annotationMode && annotationWorkspace.selected?.kind === "text" &&
              !(event.target instanceof Element && event.target.closest("[data-annotation-editor]"))) {
            event.preventDefault(); event.stopPropagation();
            annotationWorkspace.editText(annotationWorkspace.selected.id);
          }
        }}
        onPointerMoveCapture={(event) => { if (annotationMode) annotationWorkspace.move(event); else handleRectanglePointerMove(event); }}
        onPointerUpCapture={(event) => { if (annotationMode) annotationWorkspace.end(event); else handleRectanglePointerUp(event); }}
        onPointerCancelCapture={(event) => { selectClick.current = false; annotationWorkspace.cancelPointer(event); handleRectanglePointerCancel(event); }}
        onLostPointerCapture={(event) => { annotationWorkspace.cancelPointer(event); handleRectanglePointerCancel(event); }}
      >
        <Profiler
          id="MyWayReactFlow"
          onRender={(
            _id,
            phase,
            actualDuration,
            baseDuration,
            _startTime,
            commitTime,
          ) => {
            diagnosticsRef.current?.record({
              kind: "react-commit",
              atMs: commitTime,
              durationMs: actualDuration,
              baseDurationMs: baseDuration,
              commitTimeMs: commitTime,
              nodeCount: nodes.length,
              phase,
            });
          }}
        >
        <ReactFlow<ReactFlowNode, ReactFlowEdge>
          nodes={cards}
          nodesDraggable={!graphBusy && !moveLocked && !annotationMode && !layout.locked && !deleteState.target}
          elementsSelectable={!annotationMode}
          nodesFocusable={!annotationMode}
          edgesFocusable={!annotationMode}
          edges={lines}
          nodeTypes={reactFlowNodeTypes}
          edgeTypes={reactFlowEdgeTypes}
          onNodeDragStart={(_, node, moving) => {
            dragged.current = true;
            const members = activeBranch?.nodeIds ?? activeManualGroup?.nodeIds;
            const ids = new Set(moving.map(item => item.id));
            if (members?.has(node.id)) members.forEach(id => ids.add(id));
            drag.current = { cancelled: false, start: new Map(nodes.filter(item => ids.has(item.id))
              .map(item => [item.id, item.position])) };
          }}
          onNodeDragStop={() => {
            if (!drag.current?.cancelled) layout.history.describe(activeBranch ? "move branch" : activeManualGroup ? "move group" : "move item");
            drag.current = null;
          }}
          onNodesChange={handleNodesChange}
          autoPanOnNodeDrag
          onEdgesChange={(changes) => {
            if (annotationMode) return;
            for (const change of changes) {
              if (change.type === "select") {
                if (change.selected) ordinaryTarget.current = change.id;
                else if (ordinaryTarget.current === change.id) ordinaryTarget.current = null;
              }
            }
            onEdgesChange(changes);
          }}
          onNodeClick={(event, node) => {
            if (!dragged.current) selectCard(node, event.currentTarget as HTMLElement, event);
          }}
          onEdgeClick={(event, edge) => openConnection(edge.id, event.currentTarget as HTMLElement)}
          onPaneClick={annotationMode || session ? undefined : () => {
            if (activeBranch) return;
            if (!session && (panel.context || (exploring && nav.view.kind!=="search"))) panel.close();
            resetHighlighting();
          }}
          onInit={(instance) => {
            instanceRef.current = instance;
            setFlowReady(true);
          }}
          onMoveEnd={onCameraMoveEnd}
          minZoom={0.05}
          maxZoom={4}
          nodesConnectable={false}
          edgesReconnectable={false}
          deleteKeyCode={null}
          multiSelectionKeyCode={null}
          selectionKeyCode={null}
          panActivationKeyCode={annotationMode ? null : "Space"}
          selectionOnDrag={false}
          onlyRenderVisibleElements
          elevateEdgesOnSelect
        >
          <AnnotationLayer annotations={annotations} workspace={annotationWorkspace} locked={annotationLocked} panThrough={annotationPan} />
          <AnnotationTooltip annotations={annotations} workspace={annotationWorkspace} locked={annotationLocked} />
          <MapTooltip graph={graphData} />
          <MapZoom fit={commands.fit.run} />
        </ReactFlow>
      </Profiler>
        {selectionRectangle && (
          <div
            style={{
              position: "fixed",
              left: Math.min(
                selectionRectangle.startX,
                selectionRectangle.endX,
              ),
              top: Math.min(
                selectionRectangle.startY,
                selectionRectangle.endY,
              ),
              width: Math.abs(
                selectionRectangle.endX - selectionRectangle.startX,
              ),
              height: Math.abs(
                selectionRectangle.endY - selectionRectangle.startY,
              ),
              border: `1px solid ${GRAPH_APPEARANCE.group}`,
              background: GRAPH_APPEARANCE.groupFill,
              pointerEvents: "none",
              zIndex: 1000,
            }}
          />
        )}
      </div>
      )}

      </div>

    </section>
    </ApplicationShell>}
  </LayoutControls>
  );
}
