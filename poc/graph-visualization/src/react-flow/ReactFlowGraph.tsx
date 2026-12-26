import { Icon } from "../shell/Icon";
import { MapTooltip } from "./MapTooltip";
import { usePanelCamera } from "./usePanelCamera";
import { mapPresentation, type Trace } from "./mapPresentation";
import { useEntitlements } from "../auth/entitlements";
import { registerWorkspace } from "../auth/workspaceLifecycle";
import { GRAPH_APPEARANCE } from "./graphAppearance.ts";
import { useWorkspaceTitle } from "./useWorkspaceTitle";
import { useLayoutViewport } from "./useLayoutViewport";
import { MapZoom } from "../shell/MapZoom";
import { ConnectionDetails, ItemDetails } from "../shell/ItemDetails";
import { WorkspacePanel } from "../shell/WorkspacePanel";
import { GraphEditor, type EditorActions, type Session } from "../shell/GraphEditor";
import { typeLabel } from "../shared/graphEditor";
import { useWorkspacePanel } from "../shell/useWorkspacePanel";
import { ApplicationShell } from "../shell/ApplicationShell";
import { ApplicationBar } from "../shell/ApplicationBar";
import { useWorkspaceCommands } from "./workspaceCommands";
import { AnnotationControls, AnnotationDeleteDialog, type AnnotationDragMode } from "./AnnotationControls";
import { AnnotationTooltip } from "./AnnotationTooltip";
import { AnnotationLayer } from "./AnnotationLayer";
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
  findDirectedPath,
  findPathsToStart,
  findUnconnectedNodeIds,
  findBranchNodeIds,
} from "../shared/graphAlgorithms";

import { graphTypeOptions } from "./graphTypeOptions";
import type { GraphSearchResult } from "../shared/graphSearch";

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
import { NodeSearchSelect } from './NodeSearchSelect'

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
const NODE_HEIGHT = 60;

type LayoutName = "grid" | "circle" | "dagre";

function positionNodes(
  nodes: ReactFlowNode[],
  edges: ReactFlowEdge[],
  layoutName: LayoutName,
): ReactFlowNode[] {
  if (layoutName === "grid") {
    const columns = Math.ceil(Math.sqrt(nodes.length));

    return nodes.map((node, index) => ({
      ...node,
      position: {
        x: (index % columns) * 200,
        y: Math.floor(index / columns) * 100,
      },
    }));
  }

  if (layoutName === "circle") {
    const nodeCount = Math.max(nodes.length, 1);
    const radius = Math.max(250, nodeCount * 25);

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
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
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
        x: (dagreNode.x ?? 0) - NODE_WIDTH / 2,
        y: (dagreNode.y ?? 0) - NODE_HEIGHT / 2,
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

  const [nodes, setNodes] = useNodesState<ReactFlowNode>([]);

  useEffect(() => {
  diagnosticsRef.current?.record({
    kind: "graph-render",
    atMs: performance.now(),
    nodeCount: nodes.length,
  });
});

  const [edges, setEdges, onEdgesChange] = useEdgesState<ReactFlowEdge>([]);

  const [isDeletingNode, setIsDeletingNode] = useState(false);

  const [isDeletingEdge, setIsDeletingEdge] = useState(false);
  const [isRefreshingGraph, setIsRefreshingGraph] = useState(false);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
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
    nodes,
    annotations,
    setAnnotations,
    annotationBusy,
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
  const fitCamera = camera.fit;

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

  const visibleManualCount = activeManualGroup
    ? nodes.filter(
        (node) => activeManualGroup.nodeIds.has(node.id) && !node.hidden,
      ).length
    : 0;

  const rectangleGestureRef = useRef<RectangleGesture | null>(null);

  const [selectionRectangle, setSelectionRectangle] =
    useState<SelectionRectangle | null>(null);

  const { plan, refresh: refreshPlan } = useEntitlements();
  const nodeLimit = plan?.limits.nodes ?? null;
  const nodeLimitReached = nodeLimit !== null && (plan?.usage.nodes ?? 0) >= nodeLimit;
  const annotationLimit = plan?.limits.annotations_per_layout ?? null;
  const annotationCeiling = annotationLimit === null ? null : Math.max(annotationLimit, layout.savedAnnotationCount);
  const annotationLocked = layout.locked || !layout.startupReady || graphBusy ||
    nodes.some((node) => node.dragging) || Boolean(deleteState.target);
  const annotationWorkspace = useAnnotationWorkspace({
    annotations, setAnnotations, locked: annotationLocked, creationLimit: annotationCeiling ?? undefined,
    toGraph: (point) => instanceRef.current?.screenToFlowPosition(point, { snapToGrid: false }) ?? point,
    onBusy: setAnnotationBusy,
    onEnterAnnotation: () => {
      rectangleGestureRef.current = null;
      setSelectionRectangle(null);
    },
  });
  const annotationMode = annotationWorkspace.mode === "annotation";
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

  const [moveLocked, setMoveLocked] = useState(false);
  const groupKeyHandler = useRef<(event: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    const memberIds =
      activeBranch?.nodeIds ?? activeManualGroup?.nodeIds;

    if (annotationMode || !memberIds) {
      groupKeyHandler.current = () => {};
      return;
    }

    const handleBranchKeyDown = (event: KeyboardEvent) => {
      if (layout.isLocked()) return;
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

      if (activeManualGroup) {
        if (!(target instanceof HTMLElement)) {
          return;
        }

        // Manual-group shortcuts apply only within the canvas.
        if (
          !target.closest(".react-flow-container") ||
          target.closest(
            "button, a, input, textarea, select, [role='button'], " +
            "[role='textbox'], [role='combobox'], [role='slider'], " +
            "[role='spinbutton']",
          ) ||
          target.isContentEditable
        ) {
          return;
        }

        const focusedNodeElement =
          target.closest<HTMLElement>(".react-flow__node");

        const targetNodeId = focusedNodeElement
          ? focusedNodeElement.dataset.id
          : nodes.find((node) => node.selected && !node.hidden)?.id;

        if (!targetNodeId || !memberIds.has(targetNodeId)) {
          return;
        }
      }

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
  }, [activeBranch, activeManualGroup, nodes, setNodes, layout.isLocked, annotationMode]);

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

    if (moveLocked || graphBusy || layout.isLocked()) {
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
            (
              activeBranch
                ? change.id === activeBranch.anchorId
                : memberIds.has(change.id)
            ),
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
    [activeBranch, activeManualGroup, setNodes, layout.isLocked, annotationMode, moveLocked, graphBusy],
  );

  const visibleBranchCount = activeBranch
    ? nodes.filter(
        (node) => activeBranch.nodeIds.has(node.id) && !node.hidden,
      ).length
    : 0;

  const [trace, setTrace] = useState<Trace | null>(null);
  const { cards, lines } = useMemo(() => mapPresentation(
    nodes, edges, trace, activeBranch ?? activeManualGroup,
    graphBusy || moveLocked || layout.locked || !!deleteState.target, annotationMode,
  ), [nodes, edges, trace, activeBranch, activeManualGroup, graphBusy, moveLocked, layout.locked, deleteState.target, annotationMode]);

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

  const [selectedNodeType, setSelectedNodeType] = useState("all");
  const [selectedEdgeType, setSelectedEdgeType] = useState("all");

  const [pathStart, setPathStart] = useState("");
  const [pathEnd, setPathEnd] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  const [availableNodeTypes, setAvailableNodeTypes] = useState<NodeType[]>([]);
  const [availableEdgeTypes, setAvailableEdgeTypes] = useState<EdgeType[]>([]);

  const nodeTypes = graphTypeOptions(graphData.nodes, availableNodeTypes);
  const edgeTypes = graphTypeOptions(graphData.edges, availableEdgeTypes);

  const resetHighlighting = useCallback(() => {
    ordinaryTarget.current = null;
    setConnectionId(null);
    setBranchSelection(null);
    setNodes(clearNodeHighlights);
    setEdges(clearEdgeHighlights);

    setTrace(null);
    setSelectedElement("None");
    setSelectedNodeForEdit(null);

    setActionMessage("");
  }, [setEdges, setNodes]);

  function fitNodeIds(nodeIds: Set<string>) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const instance = instanceRef.current;

        if (!instance) {
          return;
        }

        const matchingNodes = instance
          .getNodes()
          .filter((node) => nodeIds.has(node.id));

        if (matchingNodes.length > 0) {
          void fitCamera({
            nodes: matchingNodes,
            padding: 0.2,
            duration: 300,
          });
        }
      });
    });
  }

  function restoreAllElements() {
    ordinaryTarget.current = null;
    setBranchSelection(null);
    setSelectedNodeType("all");
    setSelectedEdgeType("all");
    setNodes(current => current.map(node => ({ ...node, hidden: false, selected: false })));
    setEdges(current => current.map(edge => ({ ...edge, hidden: false, selected: false })));
    setTrace(null);
    setSelectedElement("None");
    setSelectedNodeForEdit(null);

  }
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

      setTrace(null);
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

      setTrace(null);
      setNodes(clearNodeHighlights);
      setEdges(current => current.map(edge => ({ ...edge, selected: edge.id === selectedEdge.id })));
      setSelectedElement(`Edge: ${String(selectedEdge.label)}`);
    },
    [setEdges, setNodes, annotationMode, isLayoutLocked],
  );

  const reopen = useRef<number | undefined>(undefined);
  const reopenEdge = useRef<number | null>(null);
  const panel = useWorkspacePanel(annotationMode);
  const deleteContext = useRef({ graphData, layout, onGraphChanged, annotationMode, panel });
  useLayoutEffect(() => { deleteContext.current = { graphData, layout, onGraphChanged, annotationMode, panel }; });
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
      deleteContext.current.panel.closeWithoutFocus();
      ordinaryTarget.current = null;
      setSelectedNodeForEdit(null);

      setTrace(null);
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
    panel.open && panel.context && item ? selectedNodeForEdit.id : null, camera.moved);

  function closePanel() {
    if (session) { editor.current?.cancel(); return; }
    if (panel.context) resetHighlighting();
    panel.close();
  }

  function openConnection(id: string, invoker?: HTMLElement) {
    const edge = edges.find(candidate => candidate.id === id);
    if (!edge || annotationMode || isLayoutLocked()) return;
    const original = graphData.edges.find(e=>e.id===edge.data?.originalId);
    if (!original || (session?.connection && session.original?.id === original.id)) return;
    replaceForm(() => {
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
    if (event.ctrlKey || event.metaKey || activeBranch?.anchorId === node.id) {
      handleNodeClick(node, event);
    } else if (session?.connection && pickEndpoint(node.data.originalId)) {
      return;
    } else if (session?.connection || session?.original?.id !== node.data.originalId) {
      replaceForm(() => {
        handleNodeClick(node);
        panel.openDetails(target);
      });
    }
  }

  function openPaths(button: HTMLElement) {
    panel.openSearch(button, false);
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".react-flow-path-controls input")?.focus());
  }

  function openResult(result: GraphSearchResult) {
    if (annotationMode || isLayoutLocked()) return;
    const invoker = document.querySelector<HTMLElement>("[data-panel-launcher]");
    handleSearchResult(result);
    if (result.kind === "edge") {
      openConnection("e-" + result.id, invoker ?? undefined);
    } else {
      const node = nodes.find(candidate => candidate.id === "n-" + result.id);
      if (!node || !invoker) return;
      handleNodeClick(node);
      panel.openDetails(invoker);
    }
  }

  function handleSearchResult(result: GraphSearchResult) {
    if (annotationMode) return;
    ordinaryTarget.current = null;
    setBranchSelection(null);

    const selectedNodeIds =
      result.kind === "node"
        ? new Set([`n-${result.id}`])
        : new Set([`n-${result.source}`, `n-${result.target}`]);

    setSelectedNodeType("all");
    setSelectedEdgeType("all");
    setNodes(current => current.map(node => ({ ...node, hidden: false })));
    setEdges(current => current.map(edge => ({ ...edge, hidden: false })));

    if (result.kind === "node") {
      const flowNodeId = `n-${result.id}`;

      setSelectedElement(`Node: ${result.title}`);
      setActionMessage(`Found ${result.detail}`);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const instance = instanceRef.current;
          const flowNode = instance?.getNode(flowNodeId);

          if (!instance || !flowNode) {
            return;
          }

          void instance.setCenter(
            flowNode.position.x + NODE_WIDTH / 2,
            flowNode.position.y + NODE_HEIGHT / 2,
            {
              zoom: 1.5,
              duration: 300,
            },
          );
        });
      });

      return;
    }

    setSelectedElement(`Edge: ${result.title}`);
    setActionMessage(`Found ${result.detail}`);
    fitNodeIds(selectedNodeIds);
  }

  function applyTypeFilters(nodeType: string, edgeType: string) {
    ordinaryTarget.current = null;
    setBranchSelection(null);

    const visibleNodeIds = new Set(
      graphData.nodes
        .filter((node) => nodeType === "all" || node.type === nodeType)
        .map((node) => `n-${node.id}`),
    );

    setNodes((currentNodes) =>
      currentNodes.map((node) => ({
        ...node,
        hidden: !visibleNodeIds.has(node.id),
        selected: false,
      })),
    );

    setEdges((currentEdges) =>
      currentEdges.map((edge) => {
        const endpointsVisible =
          visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target);

        const typeVisible =
          edgeType === "all" || edge.data?.edgeType === edgeType;

        return {
          ...edge,
          hidden: !endpointsVisible || !typeVisible,
          selected: false,
        };
      }),
    );

    setTrace(null);
    setSelectedElement("None");

    if (nodeType === "all" && edgeType === "all") {
      setActionMessage("Showing all Node and Edge types");
    } else {
      const nodeMessage =
        nodeType === "all" ? "all Node types" : `Node type: ${nodeType}`;

      const edgeMessage =
        edgeType === "all" ? "all Edge types" : `Edge type: ${edgeType}`;

      setActionMessage(`Showing ${nodeMessage}; ${edgeMessage}`);
    }

    fitNodeIds(visibleNodeIds);
  }

  function handleNodeTypeFilter(nodeType: string) {
    setSelectedNodeType(nodeType);
    applyTypeFilters(nodeType, selectedEdgeType);
  }

  function handleEdgeTypeFilter(edgeType: string) {
    setSelectedEdgeType(edgeType);
    applyTypeFilters(selectedNodeType, edgeType);
  }

  function handleShowFreeNodes() {
    if (annotationMode) return;
    ordinaryTarget.current = null;
    setBranchSelection(null);

    const freeNodeIds = new Set(
      findUnconnectedNodeIds(graphData).map(
        (nodeId) => `n-${nodeId}`,
      ),
    );

    setSelectedNodeType("all");
    setSelectedEdgeType("all");
    setSelectedNodeForEdit(null);

    if (freeNodeIds.size === 0) {
      restoreAllElements();
      setActionMessage("No free Nodes found");
      return;
    }

    setNodes(current => current.map(node => ({ ...node, hidden: false, selected: false })));
    setEdges(current => current.map(edge => ({ ...edge, hidden: false, selected: false })));
    setTrace({ badges: new Map(Array.from(freeNodeIds, id => [id, "•"])), edges: new Set() });

    setSelectedElement(`Free Nodes: ${freeNodeIds.size}`);

    setActionMessage(
      `${freeNodeIds.size} free Node${freeNodeIds.size === 1 ? "" : "s"} found`,
    );

    fitNodeIds(freeNodeIds);
  }

  function handleHighlightPathsToStart() {
    if (annotationMode) return;
    ordinaryTarget.current = null;
    setBranchSelection(null);

    if (!selectedNodeForEdit) {
      setActionMessage("Select an item first");
      return;
    }

    const selectedNodeId = selectedNodeForEdit.data.originalId;

    const ancestorSubgraph = findPathsToStart(
      graphData,
      selectedNodeId,
    );

    if (!ancestorSubgraph) {
      setActionMessage(`Node not found: ${selectedNodeId}`);
      return;
    }

    const ancestorNodeIds = new Set(
      ancestorSubgraph.nodeIds.map((nodeId) => `n-${nodeId}`),
    );

    const ancestorEdgeIds = new Set(
      ancestorSubgraph.edgeIds.map((edgeId) => `e-${edgeId}`),
    );

    setSelectedNodeType("all");
    setSelectedEdgeType("all");

    setNodes(current => current.map(node => ({ ...node, hidden: false, selected: false })));
    setEdges(current => current.map(edge => ({ ...edge, hidden: false, selected: false })));
    setTrace({ badges: new Map(Array.from(ancestorNodeIds, id => [id, "↑"])), edges: ancestorEdgeIds, roots: true });

    setSelectedElement(
      `Paths to start: ${String(selectedNodeForEdit.data.label)}`,
    );

    const rootMessage =
      ancestorSubgraph.rootNodeIds.length === 0
        ? "no root Node found"
        : `${ancestorSubgraph.rootNodeIds.length} root Node${
            ancestorSubgraph.rootNodeIds.length === 1 ? "" : "s"
          }`;

    setActionMessage(
      `Paths to start: ${ancestorSubgraph.nodeIds.length} Nodes, ` +
        `${ancestorSubgraph.edgeIds.length} Edges, ${rootMessage}`,
    );

    fitNodeIds(ancestorNodeIds);
  }

  function handleHighlightPath() {
    if (annotationMode) return;
    ordinaryTarget.current = null;
    setBranchSelection(null);

    const startValue = pathStart.trim();
    const endValue = pathEnd.trim();

    if (!startValue || !endValue) {
      setActionMessage("Enter both path Node IDs");
      return;
    }

    const startNodeId = Number(startValue);
    const endNodeId = Number(endValue);

    if (!Number.isInteger(startNodeId) || !Number.isInteger(endNodeId)) {
      setActionMessage("Path Node IDs must be integers");
      return;
    }

    const path = findDirectedPath(graphData, startNodeId, endNodeId);

    setSelectedNodeType("all");
    setSelectedEdgeType("all");

    if (!path) {
      /*
       * A failed valid search must clear the previous
       * path so stale highlighting is not misleading.
       */
      restoreAllElements();

      setActionMessage(`No directed path from ${startNodeId} to ${endNodeId}`);

      return;
    }

    const pathNodeIds = new Set(path.nodeIds.map((nodeId) => `n-${nodeId}`));

    const pathEdgeIds = new Set(path.edgeIds.map((edgeId) => `e-${edgeId}`));

    setNodes(current => current.map(node => ({ ...node, hidden: false, selected: false })));
    setEdges(current => current.map(edge => ({ ...edge, hidden: false, selected: false })));
    setTrace({ badges: new Map(Array.from(pathNodeIds, (id, i) => [id, String(i + 1)])), edges: pathEdgeIds });

    const startNodeLabel =
      graphData.nodes.find((node) => node.id === startNodeId)?.label ??
      String(startNodeId);

    const endNodeLabel =
      graphData.nodes.find((node) => node.id === endNodeId)?.label ??
      String(endNodeId);

    setSelectedElement(`Path: ${startNodeLabel} → ${endNodeLabel}`);

    setActionMessage(
      `Path found: ${path.nodeIds.length} nodes, ${path.edgeIds.length} edges`,
    );

    fitNodeIds(pathNodeIds);
  }

  const arrangeDialog = useRef<HTMLDialogElement>(null);
  const requestedLayout = useRef<LayoutName>("grid");
  const runLayout = useCallback(
    (layoutName: LayoutName, confirmed = false) => {
      if (annotationMode || layout.isLocked() || layout.blocked) return;
      if (layout.dirty && !confirmed) {
        requestedLayout.current = layoutName;
        arrangeDialog.current?.showModal();
        return;
      }
      setBranchSelection(null);

      const layoutStartedAt = performance.now();

      currentLayoutRef.current = layoutName;

      const positionedNodes = positionNodes(nodes, edges, layoutName);

      setNodes(positionedNodes);

      setMetrics((current) => ({
        ...current,
        layoutMs: performance.now() - layoutStartedAt,
      }));

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          void fitCamera({
            padding: 0.1,
            duration: 300,
          });
        });
      });
    },
    [edges, nodes, setNodes, layout.isLocked, layout.blocked, layout.dirty, annotationMode, fitCamera],
  );

  useLayoutEffect(() => registerWorkspace({
    dirty: layout.dirty,
    leaveEditor: session ? replaceForm : undefined,
    busy: layout.blocked || layout.locked || Boolean(annotationWorkspace.editor) || annotationWorkspace.gestureActive,
    save: () => layout.save(),
    preserve: () => layout.preserveRecovery(),
    stopRecovery: layout.stopRecovery,
  }));

  const commands = useWorkspaceCommands({
    annotationMode, nodeLimitReason: nodeLimitReached ? "Free node limit reached" : undefined, blocked: layout.blocked, locked: layout.locked, dirty: layout.dirty && !layout.initialSaveBlocked, saveProtected: Boolean(annotationWorkspace.editor), ready: flowReady && layout.startupReady,
  }, {
    save: () => {
      if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]') ||
          annotationWorkspace.editor) {
        setActionMessage("Finish or cancel the current operation first."); return;
      }
      return layout.save();
    }, focusForm, arrange: name => runLayout(name), reset: () => {
      setManualGroup(null);
      if (!session && panel.context) panel.close();
      resetHighlighting();
    },
    fit: () => { void fitCamera({ padding: 0.1, duration: 300 }); },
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
        annotationWorkspace.cancel();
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
    setTrace(null);
    setSelectedElement("None");
    const selected = elements.nodes.find(node=>node.data.originalId===reopen.current);
    reopen.current = undefined;
    setSelectedNodeForEdit(selected ?? null);
    if (selected) {
      ordinaryTarget.current = selected.id;
      setNodes(previous=>previous.map(n=>({...n, selected:n.id===selected.id})));
    }
    setSelectedNodeType("all");
    setSelectedEdgeType("all");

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
      profileName={profileName} dirty={layout.dirty} moveLocked={moveLocked}
      toggleMove={() => setMoveLocked(value => !value)} paths={openPaths}
      closePanel={closePanel} showUnconnected={() => { handleShowFreeNodes(); panel.openSearch(undefined, false); }}
      layoutName={layout.active?.name ?? "Unsaved initial layout"} status={surface.status}
      layoutItems={surface.items} save={commands.save} commands={commands}
      workspace={annotationWorkspace} modeLocked={annotationLocked}
      menuBlocked={graphBusy || surface.dialogOpen || Boolean(deleteState.target) || Boolean(annotationWorkspace.deleteTarget) ||
        Boolean(annotationWorkspace.editor) || annotationWorkspace.gestureActive || Boolean(selectionRectangle) ||
        nodes.some(node => node.dragging) || layout.phase === "recovery"}
      panel={panel} replaceForm={replaceForm} exportDiagnostics={diagnosticsRef.current ? exportDiagnostics : undefined}
    />}>
  <section className="react-flow-panel" onKeyDown={event => {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.target instanceof Element &&
        event.target.closest('dialog, [role="dialog"], [aria-expanded="true"]')) return;
    if (event.key === "Escape" && panel.open && !annotationMode) {
      event.preventDefault();
      closePanel();
    }
    if (event.key === "Enter" && event.target instanceof Element && event.target.matches(".inspector")) {
      event.preventDefault();
      editSelection();
    }
  }}>
    <dialog className="layout-dialog" ref={arrangeDialog} aria-label="Replace arrangement">
      <p>Replace the current unsaved item arrangement?</p>
      <button onClick={()=>arrangeDialog.current?.close()}>Cancel</button>
      <button onClick={()=>{arrangeDialog.current?.close(); runLayout(requestedLayout.current,true)}}>Replace arrangement</button>
    </dialog>
    <LayoutMessages layout={layout} onRefreshGraph={refreshGraphForLayout} />
    {moveLocked && <button className="move-lock" onClick={() => setMoveLocked(false)}>🔒 Unlock movement</button>}
    {!panel.open && <div className="map-count">{graphData.nodes.length} items　·　{graphData.edges.length} connections</div>}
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
      inspector={session ? <></> : panel.context === "details" && connectionDetail ?
        <ConnectionDetails key={"edge-"+connectionDetail.id} graph={graphData} edge={connectionDetail}
          close={closePanel} edit={()=>editRecord(connectionDetail)}
          select={id=>{
            const node = nodes.find(n=>n.data.originalId===id);
            if (node) {
              handleNodeClick(node);
              panel.openDetails(document.querySelector<HTMLElement>('.react-flow__node[data-id="n-'+id+'"]') ?? undefined);
            }
          }}
          remove={()=>deletion.open({kind:"edge",id:connectionDetail.id})}/>
        : panel.context === "details" && item && <ItemDetails key={item.id} graph={graphData} item={item}
        hiddenEdges={new Set(edges.filter(e=>e.hidden).map(e=>e.data?.originalId))}
        close={closePanel} edit={()=>editRecord(item)} remove={handleDeleteNode}
        connect={() => {
          if (!commands.createEdge.enabled) return;

          commands.createEdge.run();
        }}
        selectEdge={id => openConnection("e-" + id)}
        branch={() => { handleSelectBranch(); panel.openSearch(undefined, false); }}
        paths={() => { handleHighlightPathsToStart(); panel.openSearch(undefined, false); }} />}
      header={session && <GraphEditor key={String(session.connection) + "-" + (session.original?.id ?? "new")}
          session={session} ref={editor}
          graph={graphData} items={availableNodeTypes} connections={availableEdgeTypes}
          reloadTypes={()=>setReloadTypes(n=>n+1)} limit={nodeLimitReached}
          busy={graphBusy || layout.locked} setBusy={setWriting} refresh={refreshEditor}
          placement={layout.active && nodes.length ? {layout_id:layout.active.id,
            rightmost_x:Math.max(...nodes.map(n=>n.position.x))} : undefined}
          finish={finishEditor}/>}

      bodies={{
        annotations: <div className="react-flow-toolbar"><AnnotationControls annotations={annotations} workspace={annotationWorkspace} locked={annotationLocked}
          planCeiling={annotationCeiling} dragMode={annotationDragMode} onDragModeChange={setAnnotationDragMode} /></div>,
        "create-node": null, "create-edge": null,
      search: <>
      <div hidden={editing} className="react-flow-product-controls">
        <fieldset className="graph-mode-controls" disabled={annotationMode}>
          <GraphSearchPanel graph={graphData} onSelect={openResult} />
        </fieldset>

        <div className="react-flow-control-group">
          <label htmlFor="react-flow-node-type">Item type</label>

          <select
            id="react-flow-node-type"
            value={selectedNodeType}
            onChange={(event) => {
              handleNodeTypeFilter(event.target.value);
            }}
          >
            <option value="all">All types</option>

            {nodeTypes.map((nodeType) => (
              <option key={nodeType} value={nodeType}>
                {typeLabel(nodeType)}
              </option>
            ))}
          </select>
        </div>

        <div className="react-flow-control-group">
          <label htmlFor="react-flow-edge-type">Connection type</label>

          <select
            id="react-flow-edge-type"
            value={selectedEdgeType}
            onChange={(event) => {
              handleEdgeTypeFilter(event.target.value);
            }}
          >
            <option value="all">All types</option>

            {edgeTypes.map((edgeType) => (
              <option key={edgeType} value={edgeType}>
                {typeLabel(edgeType)}
              </option>
            ))}
          </select>
        </div>

        <fieldset className="graph-mode-controls" disabled={annotationMode}>
        <div className="react-flow-control-group react-flow-path-controls">

          <label>From</label>

            <NodeSearchSelect
              nodes={graphData.nodes}
              value={pathStart}
              placeholder="Start item"
              onChange={setPathStart}
            />

          <label>To</label>

            <NodeSearchSelect
              nodes={graphData.nodes}
              value={pathEnd}
              placeholder="End item"
              onChange={setPathEnd}
            />

          <button type="button" onClick={handleHighlightPath}>
            Find path
          </button>
        </div>

        <div className="react-flow-control-group">
          <label>Navigation</label>

          <button
            type="button"
            onClick={handleSelectBranch}
            disabled={!selectedNodeForEdit || Boolean(activeManualGroup)}
            title={
              activeManualGroup
                ? "Clear the manual group before selecting a branch"
                : selectedNodeForEdit
                  ? "Select this item and all its descendants"
                  : "Select an item first"
            }
          >
            Select branch
          </button>

          <span>
            Manual group: Ctrl/Cmd + click to add or remove an item.
            <br />
            Shift + drag: replace; Ctrl/Cmd + Shift + drag: add.
            {activeBranch && (
              <> Clear branch selection before selecting manual members.</>
            )}
          </span>

          {activeManualGroup && (
            <>
              <button
                type="button"
                onClick={() => setManualGroup(null)}
              >
                Clear group
              </button>

              <span>
                Manual group: {activeManualGroup.nodeIds.size} selected;{" "}
                {visibleManualCount} visible,{" "}
                {activeManualGroup.nodeIds.size - visibleManualCount} hidden
                <br />
                Drag any member to move the group.
                <br />
                Focus a member: Arrow keys move 10;
                Shift + Arrow moves 50.
              </span>
            </>
          )}

          <button
            type="button"
            disabled={!activeBranch}
            onClick={() => {
              if (!activeBranch) {
                return;
              }

              setManualGroup({
                nodeIds: new Set(activeBranch.nodeIds),
              });

              setBranchSelection(null);
            }}
          >
            Convert to manual group
          </button>

          <button
            type="button"
            onClick={() => setBranchSelection(null)}
            disabled={!activeBranch}
          >
            Cancel branch selection
          </button>

          {activeBranch && (
            <span>
              Selected branch: {activeBranch.nodeIds.size} of{" "}
              {graphData.nodes.length} Nodes; {visibleBranchCount} visible,{" "}
              {activeBranch.nodeIds.size - visibleBranchCount} hidden
              <br />
              Arrow keys: move 10; Shift + Arrow: move 50
            </span>
          )}

          <button
            type="button"
            onClick={handleHighlightPathsToStart}
            disabled={!selectedNodeForEdit}
            title={
              selectedNodeForEdit
                ? "Show every incoming path to this item"
                : "Select an item first"
            }
          >
            Paths to start
          </button>

          <button
            type="button"
            onClick={handleShowFreeNodes}
            title="Show items without incoming or outgoing connections"
          >
            Show unconnected items
          </button>
        </div>

        </fieldset>
      </div>
      {actionMessage && <p role="status" className="react-flow-action-message">{actionMessage}</p>}

      </>,
      }} />

    <div className="react-flow-workspace">
      {layout.startupReady && !graphData.nodes.length && !annotationMode && !panel.open && <div className="first-run-hint">
        <h2>Start with a person, a place or a moment.</h2>
        <p>You can add connections later.</p>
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
          <div style={{ textAlign: "center", padding: 24 }}>
            <h3>Unsaved layout recovery found</h3>

            <p>
              My Way found unsaved layout changes from a
              previous session.
            </p>

            <p>
              Restore them, or discard the recovery and continue
              with the server layout.
            </p>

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
          const step = event.shiftKey ? 50 : 10;
          const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
          const delta = direction[event.key as keyof typeof direction];
          if (delta && annotationWorkspace.moveSelectedShape(delta[0] * step, delta[1] * step)) {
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
          onNodeDragStop={() => { drag.current = null; }}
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
            if (!session && panel.context) panel.close();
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
