import { nodeLimitMessage, planLimitMessage, useEntitlements } from "../auth/entitlements";
import { registerWorkspace } from "../auth/workspaceLifecycle";
import { GRAPH_APPEARANCE } from "./graphAppearance.ts";
import { useWorkspaceTitle } from "./useWorkspaceTitle";
import { useLayoutViewport } from "./useLayoutViewport";
import { MapZoom } from "../shell/MapZoom";
import { ItemDetails } from "../shell/ItemDetails";
import { WorkspacePanel } from "../shell/WorkspacePanel";
import { CreatePanelTabs } from "../shell/CreatePanelTabs";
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
  createEdge,
  createNode,
  deleteEdge,
  deleteNode,
  fetchEdgeTypes,
  fetchNodeTypes,
  updateEdge,
  updateNode,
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

interface PropertyRow {
  key: string;
  value: string;
}

function propertyRowsToObject(rows: PropertyRow[]): Record<string, unknown> {
  return Object.fromEntries(
    rows
      .map((row) => [row.key.trim(), row.value])
      .filter(([key]) => key.length > 0),
  );
}

function objectToPropertyRows(
  attributes: Record<string, unknown>,
): PropertyRow[] {
  return Object.entries(attributes).map(([key, value]) => ({
    key,
    value: String(value),
  }));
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
  const [isCreatingNode, setIsCreatingNode] = useState(false);
  const [isUpdatingNode, setIsUpdatingNode] = useState(false);
  const [isCreatingEdge, setIsCreatingEdge] = useState(false);
  const [isUpdatingEdge, setIsUpdatingEdge] = useState(false);
  const [isDeletingEdge, setIsDeletingEdge] = useState(false);
  const [isRefreshingGraph, setIsRefreshingGraph] = useState(false);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [annotationBusy, setAnnotationBusy] = useState(false);
  const [flowReady, setFlowReady] = useState(false);
  const graphBusy = isCreatingNode || isUpdatingNode || isDeletingNode ||
    isCreatingEdge || isUpdatingEdge || isDeletingEdge || isRefreshingGraph;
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


  const ordinaryTarget = useRef<string | null>(null);
  const [deleteState, setDeleteState] = useState<DeleteState>(EMPTY_DELETE_STATE);
  const [selectedElement, setSelectedElement] = useState("None");
  const [selectedNodeForEdit, setSelectedNodeForEdit] =
    useState<ReactFlowNode | null>(null);
  const [selectedEdgeForEdit, setSelectedEdgeForEdit] =
    useState<ReactFlowEdge | null>(null);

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
    if (annotationMode || layout.isLocked() || event.button !== 0 || !event.shiftKey) {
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

      const bounds = element.getBoundingClientRect();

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

const handleNodesChange = useCallback(
  (changes: NodeChange<ReactFlowNode>[]) => {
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

    if (layout.isLocked()) {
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
    [activeBranch, activeManualGroup, setNodes, layout.isLocked, annotationMode],
  );

  const visibleBranchCount = activeBranch
    ? nodes.filter(
        (node) => activeBranch.nodeIds.has(node.id) && !node.hidden,
      ).length
    : 0;

  const previewNodes = activeBranch
    ? nodes.map((node) => {
        const isMember = activeBranch.nodeIds.has(node.id);
        const isAnchor = node.id === activeBranch.anchorId;

        return {
          ...node,
          selected: isAnchor,
          draggable: isAnchor,
          style: {
            ...node.style,
            opacity: isMember ? 1 : 0.2,
            border: isAnchor
              ? `4px solid ${GRAPH_APPEARANCE.emphasis}`
              : isMember
                ? `3px solid ${GRAPH_APPEARANCE.endpoint}`
                : `2px solid ${GRAPH_APPEARANCE.border}`,
          },
        };
      })
    : activeManualGroup
      ? nodes.map((node) => {
          const isMember = activeManualGroup.nodeIds.has(node.id);

          return {
            ...node,
            style: {
              ...node.style,
              opacity: 1,
              border: isMember
                ? `3px solid ${GRAPH_APPEARANCE.group}`
                : `2px solid ${GRAPH_APPEARANCE.border}`,
              boxShadow: isMember
                ? GRAPH_APPEARANCE.groupShadow
                : "none",
            },
          };
        })
      : nodes;

  const interactionNodes = useMemo(() => {
    // Suppress graph highlights while editing annotations without clearing Graph state.
    if (annotationMode) return clearNodeHighlights(nodes).map((node) => ({ ...node, draggable: false }));
    if (moveLocked || layout.locked || deleteState.target) return previewNodes.map((node) => ({ ...node, draggable: false }));
    return previewNodes;
  }, [moveLocked, annotationMode, nodes, layout.locked, deleteState.target, previewNodes]);

  const annotationEdges = useMemo(() => annotationMode ? clearEdgeHighlights(edges) : edges, [annotationMode, edges]);

  const previewEdges = activeBranch
    ? edges.map((edge) => {
        const touchesBranch =
          activeBranch.nodeIds.has(edge.source) ||
          activeBranch.nodeIds.has(edge.target);

        return {
          ...edge,
          selected: false,
          style: {
            ...edge.style,
            opacity: touchesBranch ? 1 : 0.15,
          },
        };
      })
    : activeManualGroup
      ? edges.map((edge) => ({
          ...edge,
          style: {
            ...edge.style,
            opacity: 1,
          },
        }))
      : edges;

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

  const [editEdgeSourceId, setEditEdgeSourceId] = useState("");
  const [editEdgeTargetId, setEditEdgeTargetId] = useState("");
  const [editEdgeTypeId, setEditEdgeTypeId] = useState("");
  const [editEdgeDescription, setEditEdgeDescription] = useState("");
  const [editEdgeProperties, setEditEdgeProperties] = useState<PropertyRow[]>(
    [],
  );

  const [editNodeTypeId, setEditNodeTypeId] = useState("");
  const [editNodeName, setEditNodeName] = useState("");
  const [editNodeDescription, setEditNodeDescription] = useState("");
  const [editNodeProperties, setEditNodeProperties] = useState<PropertyRow[]>(
    [],
  );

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
  const [nodeFeedback, setNodeFeedback] = useState<{ error?: string; success?: string }>({});
  const [edgeFeedback, setEdgeFeedback] = useState<{ error?: string; success?: string }>({});
  const [availableNodeTypes, setAvailableNodeTypes] = useState<NodeType[]>([]);
  const [availableEdgeTypes, setAvailableEdgeTypes] = useState<EdgeType[]>([]);
  const [newNodeTypeId, setNewNodeTypeId] = useState("");
  const [newNodeProperties, setNewNodeProperties] = useState<PropertyRow[]>([]);
  const [newNodeName, setNewNodeName] = useState("");
  const [newNodeDescription, setNewNodeDescription] = useState("");

  const [newEdgeSourceId, setNewEdgeSourceId] = useState("");
  const [newEdgeTargetId, setNewEdgeTargetId] = useState("");
  const [newEdgeTypeId, setNewEdgeTypeId] = useState("");
  const [newEdgeDescription, setNewEdgeDescription] = useState("");
  const [newEdgeProperties, setNewEdgeProperties] = useState<PropertyRow[]>([]);
  const nodeTypes = graphTypeOptions(graphData.nodes, availableNodeTypes);
  const edgeTypes = graphTypeOptions(graphData.edges, availableEdgeTypes);

  const resetHighlighting = useCallback(() => {
    ordinaryTarget.current = null;
    setBranchSelection(null);
    setNodes(clearNodeHighlights);
    setEdges(clearEdgeHighlights);

    setSelectedElement("None");
    setSelectedNodeForEdit(null);
    setSelectedEdgeForEdit(null);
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
    setNodes((currentNodes) =>
      currentNodes.map((node) => ({
        ...node,
        hidden: false,
        selected: false,
        style: {
          ...node.style,
          opacity: 1,
          border: `2px solid ${GRAPH_APPEARANCE.border}`,
        },
      })),
    );

    setEdges((currentEdges) =>
      currentEdges.map((edge) => ({
        ...edge,
        hidden: false,
        selected: false,
        style: {
          ...edge.style,
          opacity: 1,
          stroke: GRAPH_APPEARANCE.edge,
          strokeWidth: GRAPH_APPEARANCE.edgeWidth,
        },
        markerEnd:
          typeof edge.markerEnd === "object"
            ? {
                ...edge.markerEnd,
                color: GRAPH_APPEARANCE.edge,
              }
            : edge.markerEnd,
      })),
    );

    setSelectedElement("None");
    setSelectedNodeForEdit(null);
    setSelectedEdgeForEdit(null);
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

      const connectedEdgeIds = new Set(
        graphData.edges
          .filter(
            (edge) =>
              `n-${edge.source}` === selectedNode.id ||
              `n-${edge.target}` === selectedNode.id,
          )
          .map((edge) => `e-${edge.id}`),
      );

      const neighbourNodeIds = new Set<string>([selectedNode.id]);

      for (const edge of graphData.edges) {
        if (`n-${edge.source}` === selectedNode.id) {
          neighbourNodeIds.add(`n-${edge.target}`);
        }

        if (`n-${edge.target}` === selectedNode.id) {
          neighbourNodeIds.add(`n-${edge.source}`);
        }
      }

      setNodes((currentNodes) =>
        currentNodes.map((node) => {
          const highlighted = neighbourNodeIds.has(node.id);

          return {
            ...node,
            selected: node.id === selectedNode.id,
            style: {
              ...node.style,
              opacity: highlighted ? 1 : 0.12,
              border: highlighted ? `3px solid ${GRAPH_APPEARANCE.emphasis}` : `2px solid ${GRAPH_APPEARANCE.border}`,
            },
          };
        }),
      );

      setEdges((currentEdges) =>
        currentEdges.map((edge) => {
          const highlighted = connectedEdgeIds.has(edge.id);

          return {
            ...edge,
            selected: false,
            style: {
              ...edge.style,
              opacity: highlighted ? 1 : 0.1,
              stroke: highlighted ? GRAPH_APPEARANCE.emphasis : GRAPH_APPEARANCE.edgeMuted,
              strokeWidth: highlighted ? GRAPH_APPEARANCE.edgeEmphasisWidth : 1,
            },
            markerEnd:
              typeof edge.markerEnd === "object"
                ? {
                    ...edge.markerEnd,
                    color: highlighted ? GRAPH_APPEARANCE.emphasis : GRAPH_APPEARANCE.edgeMuted,
                  }
                : edge.markerEnd,
          };
        }),
      );
      setSelectedEdgeForEdit(null);
      ordinaryTarget.current = selectedNode.id;
      setSelectedNodeForEdit(selectedNode);

      const selectedGraphNode = graphData.nodes.find(
        (node) => `n-${node.id}` === selectedNode.id,
      );

      const selectedNodeType = availableNodeTypes.find(
        (type) => type.code === selectedNode.data.nodeType,
      );

      setEditNodeTypeId(selectedNodeType ? String(selectedNodeType.id) : "");

      setEditNodeName(
        selectedGraphNode?.label ?? String(selectedNode.data.label),
      );

      setEditNodeDescription(selectedGraphNode?.description ?? "");

      setEditNodeProperties(
        objectToPropertyRows(selectedGraphNode?.attributes ?? {}),
      );

      setSelectedElement(`Node: ${String(selectedNode.data.label)}`);
    },
    [graphData, branchSelection, availableNodeTypes, setEdges, setNodes, annotationMode, isLayoutLocked],
  );

  const handleEdgeClick = useCallback(
    (selectedEdge: ReactFlowEdge) => {
      if (annotationMode || isLayoutLocked()) return;
      setBranchSelection(null);

      setSelectedNodeForEdit(null);
      ordinaryTarget.current = selectedEdge.id;
      setSelectedEdgeForEdit(selectedEdge);
      const selectedGraphEdge = graphData.edges.find(
        (edge) => `e-${edge.id}` === selectedEdge.id,
      );

      const selectedEdgeType = availableEdgeTypes.find(
        (type) => type.code === selectedEdge.data?.edgeType,
      );

      setEditEdgeSourceId(
        selectedGraphEdge ? String(selectedGraphEdge.source) : "",
      );

      setEditEdgeTargetId(
        selectedGraphEdge ? String(selectedGraphEdge.target) : "",
      );

      setEditEdgeTypeId(selectedEdgeType ? String(selectedEdgeType.id) : "");

      setEditEdgeDescription(selectedGraphEdge?.description ?? "");

      setEditEdgeProperties(
        objectToPropertyRows(selectedGraphEdge?.attributes ?? {}),
      );

      const connectedNodeIds = new Set([
        selectedEdge.source,
        selectedEdge.target,
      ]);

      setNodes((currentNodes) =>
        currentNodes.map((node) => {
          const highlighted = connectedNodeIds.has(node.id);

          return {
            ...node,
            selected: false,
            style: {
              ...node.style,
              opacity: highlighted ? 1 : 0.12,
              border: highlighted ? `3px solid ${GRAPH_APPEARANCE.emphasis}` : `2px solid ${GRAPH_APPEARANCE.border}`,
            },
          };
        }),
      );

      setEdges((currentEdges) =>
        currentEdges.map((edge) => {
          const highlighted = edge.id === selectedEdge.id;

          return {
            ...edge,
            selected: highlighted,
            style: {
              ...edge.style,
              opacity: highlighted ? 1 : 0.1,
              stroke: highlighted ? GRAPH_APPEARANCE.emphasis : GRAPH_APPEARANCE.edgeMuted,
              strokeWidth: highlighted ? GRAPH_APPEARANCE.edgeEmphasisWidth : 1,
            },
            markerEnd:
              typeof edge.markerEnd === "object"
                ? {
                    ...edge.markerEnd,
                    color: highlighted ? GRAPH_APPEARANCE.emphasis : GRAPH_APPEARANCE.edgeMuted,
                  }
                : edge.markerEnd,
          };
        }),
      );

      setSelectedElement(`Edge: ${String(selectedEdge.label)}`);
    },
    [graphData.edges, availableEdgeTypes, setEdges, setNodes, annotationMode, isLayoutLocked],
  );

  const deleteContext = useRef({ graphData, layout, onGraphChanged, annotationMode });
  useLayoutEffect(() => { deleteContext.current = { graphData, layout, onGraphChanged, annotationMode }; });
  const [deletion] = useState(() => createGraphDeletionController({
    graph: () => deleteContext.current.graphData,
    available: () => !deleteContext.current.annotationMode && !deleteContext.current.layout.blocked && !deleteContext.current.layout.isLocked(),
    remove: target => target.kind === "node" ? deleteNode(target.id) : deleteEdge(target.id),
    refresh: () => deleteContext.current.onGraphChanged(),
    onBusy: (busy, target) => target.kind === "node" ? setIsDeletingNode(busy) : setIsDeletingEdge(busy),
    onState: setDeleteState,
    onMessage: setActionMessage,
    onDeleted: target => {
      if (target.kind === "node") refreshPlan();
      ordinaryTarget.current = null;
      setSelectedNodeForEdit(null);
      setSelectedEdgeForEdit(null);
      setSelectedElement("None");
      const id = `${target.kind === "node" ? "n" : "e"}-${target.id}`;
      if (target.kind === "node") setNodes(nodes => nodes.map(node => node.id === id ? { ...node, selected: false } : node));
      else setEdges(edges => edges.map(edge => edge.id === id ? { ...edge, selected: false } : edge));
    },
  }));

  const panel = useWorkspacePanel(annotationMode);
  const createActive = panel.open && (panel.view === "create-node" || panel.view === "create-edge");
  function focusForm(key: "createNode" | "createEdge", invoker?: HTMLElement) {
    const trigger = invoker ?? document.activeElement?.closest<HTMLElement>(".dock button, .react-flow__node")
      ?? document.querySelector<HTMLElement>(".react-flow-container") ?? undefined;
    if (key === "createNode") panel.openCreateNode(trigger);
    else panel.openCreateEdge(trigger);
  }

  const item = selectedNodeForEdit && graphData.nodes.find(node => node.id === selectedNodeForEdit.data.originalId);
  const editing = panel.context === "edit" && Boolean(item || selectedEdgeForEdit);

  function closePanel() {
    if (panel.context) resetHighlighting();
    panel.close();
  }

  function openConnection(id: string, invoker?: HTMLElement) {
    const edge = edges.find(candidate => candidate.id === id);
    if (!edge || annotationMode || isLayoutLocked()) return;
    handleEdgeClick(edge);
    if (invoker) panel.openDetails(invoker);
    panel.edit();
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

    const selectedEdgeId =
      result.kind === "edge" ? `e-${result.id}` : null;

    setSelectedNodeType("all");
    setSelectedEdgeType("all");
    setSelectedNodeForEdit(null);
    setSelectedEdgeForEdit(null);

    setNodes((currentNodes) =>
      currentNodes.map((node) => {
        const isSelectedNode =
          result.kind === "node" && selectedNodeIds.has(node.id);

        const isEndpoint =
          result.kind === "edge" && selectedNodeIds.has(node.id);

        return {
          ...node,
          hidden: false,
          selected: isSelectedNode,
          style: {
            ...node.style,
            opacity: 1,
            border: isSelectedNode
              ? `3px solid ${GRAPH_APPEARANCE.emphasis}`
              : isEndpoint
                ? `3px solid ${GRAPH_APPEARANCE.endpoint}`
                : `2px solid ${GRAPH_APPEARANCE.border}`,
          },
        };
      }),
    );

    setEdges((currentEdges) =>
      currentEdges.map((edge) => {
        const isSelectedEdge = edge.id === selectedEdgeId;

        return {
          ...edge,
          hidden: false,
          selected: isSelectedEdge,
          style: {
            ...edge.style,
            opacity: 1,
            stroke: isSelectedEdge ? GRAPH_APPEARANCE.emphasis : GRAPH_APPEARANCE.edge,
            strokeWidth: isSelectedEdge ? GRAPH_APPEARANCE.edgeEmphasisWidth : GRAPH_APPEARANCE.edgeWidth,
          },
          markerEnd:
            typeof edge.markerEnd === "object"
              ? {
                  ...edge.markerEnd,
                  color: isSelectedEdge ? GRAPH_APPEARANCE.emphasis : GRAPH_APPEARANCE.edge,
                }
              : edge.markerEnd,
        };
      }),
    );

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
        style: {
          ...node.style,
          opacity: 1,
          border: `2px solid ${GRAPH_APPEARANCE.border}`,
        },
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
          style: {
            ...edge.style,
            opacity: 1,
            stroke: GRAPH_APPEARANCE.edge,
            strokeWidth: GRAPH_APPEARANCE.edgeWidth,
          },
          markerEnd:
            typeof edge.markerEnd === "object"
              ? {
                  ...edge.markerEnd,
                  color: GRAPH_APPEARANCE.edge,
                }
              : edge.markerEnd,
        };
      }),
    );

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

  async function handleUpdateEdge() {
    if (annotationMode || layout.isLocked()) return;
    if (!selectedEdgeForEdit) {
      return;
    }

    if (!selectedEdgeForEdit.data) {
      setActionMessage("Selected Edge has no data");
      return;
    }

    const sourceNodeId = Number(editEdgeSourceId);
    const targetNodeId = Number(editEdgeTargetId);
    const edgeTypeId = Number(editEdgeTypeId);

    if (!Number.isInteger(sourceNodeId) || sourceNodeId <= 0) {
      setActionMessage("Select a valid source Node");
      return;
    }

    if (!Number.isInteger(targetNodeId) || targetNodeId <= 0) {
      setActionMessage("Select a valid target Node");
      return;
    }

    if (!Number.isInteger(edgeTypeId) || edgeTypeId <= 0) {
      setActionMessage("Select a valid Edge type");
      return;
    }

    const properties = propertyRowsToObject(editEdgeProperties);

    setIsUpdatingEdge(true);

    try {
      await updateEdge(selectedEdgeForEdit.data.originalId, {
        source_node_id: sourceNodeId,
        target_node_id: targetNodeId,
        edge_type_id: edgeTypeId,
        description: editEdgeDescription.trim() || null,
        properties,
      });

      await onGraphChanged();

      setSelectedEdgeForEdit(null);
      setActionMessage("Edge updated");
    } catch (updateError) {
      setActionMessage(
        updateError instanceof Error
          ? updateError.message
          : "Failed to update Edge",
      );
    } finally {
      setIsUpdatingEdge(false);
    }
  }

  function handleDeleteEdge() {
    if (annotationMode) return;
    if (selectedEdgeForEdit?.data) deletion.open({ kind: "edge", id: selectedEdgeForEdit.data.originalId });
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
    setSelectedEdgeForEdit(null);

    if (freeNodeIds.size === 0) {
      restoreAllElements();
      setActionMessage("No free Nodes found");
      return;
    }

    setNodes((currentNodes) =>
      currentNodes.map((node) => {
        const isFreeNode = freeNodeIds.has(node.id);

        return {
          ...node,
          hidden: false,
          selected: false,
          style: {
            ...node.style,
            opacity: isFreeNode ? 1 : 0.08,
            border: isFreeNode
              ? `4px solid ${GRAPH_APPEARANCE.group}`
              : `2px solid ${GRAPH_APPEARANCE.border}`,
          },
        };
      }),
    );

    setEdges((currentEdges) =>
      currentEdges.map((edge) => ({
        ...edge,
        hidden: false,
        selected: false,
        style: {
          ...edge.style,
          opacity: 0.08,
          stroke: GRAPH_APPEARANCE.edgeMuted,
          strokeWidth: 1,
        },
        markerEnd:
          typeof edge.markerEnd === "object"
            ? {
                ...edge.markerEnd,
                color: GRAPH_APPEARANCE.edgeMuted,
              }
            : edge.markerEnd,
      })),
    );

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

    const rootNodeIds = new Set(
      ancestorSubgraph.rootNodeIds.map((nodeId) => `n-${nodeId}`),
    );

    const selectedFlowNodeId = `n-${selectedNodeId}`;

    setSelectedNodeType("all");
    setSelectedEdgeType("all");
    setSelectedEdgeForEdit(null);

    setNodes((currentNodes) =>
      currentNodes.map((node) => {
        const isInPath = ancestorNodeIds.has(node.id);
        const isSelectedNode = node.id === selectedFlowNodeId;
        const isRootNode = rootNodeIds.has(node.id);

        let border = `2px solid ${GRAPH_APPEARANCE.border}`;

        if (isInPath) {
          border = `3px solid ${GRAPH_APPEARANCE.endpoint}`;
        }

        if (isRootNode) {
          border = `3px solid ${GRAPH_APPEARANCE.group}`;
        }

        if (isSelectedNode) {
          border = `4px solid ${GRAPH_APPEARANCE.emphasis}`;
        }

        return {
          ...node,
          hidden: false,
          selected: isSelectedNode,
          style: {
            ...node.style,
            opacity: isInPath ? 1 : 0.08,
            border,
          },
        };
      }),
    );

    setEdges((currentEdges) =>
      currentEdges.map((edge) => {
        const isInPath = ancestorEdgeIds.has(edge.id);

        return {
          ...edge,
          hidden: false,
          selected: false,
          style: {
            ...edge.style,
            opacity: isInPath ? 1 : 0.08,
            stroke: isInPath ? GRAPH_APPEARANCE.emphasis : GRAPH_APPEARANCE.edgeMuted,
            strokeWidth: isInPath ? GRAPH_APPEARANCE.edgeEmphasisWidth : 1,
          },
          markerEnd:
            typeof edge.markerEnd === "object"
              ? {
                  ...edge.markerEnd,
                  color: isInPath ? GRAPH_APPEARANCE.emphasis : GRAPH_APPEARANCE.edgeMuted,
                }
              : edge.markerEnd,
        };
      }),
    );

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

    setNodes((currentNodes) =>
      currentNodes.map((node) => {
        const highlighted = pathNodeIds.has(node.id);

        return {
          ...node,
          hidden: false,
          selected: false,
          style: {
            ...node.style,
            opacity: highlighted ? 1 : 0.08,
            border: highlighted ? `3px solid ${GRAPH_APPEARANCE.emphasis}` : `2px solid ${GRAPH_APPEARANCE.border}`,
          },
        };
      }),
    );

    setEdges((currentEdges) =>
      currentEdges.map((edge) => {
        const highlighted = pathEdgeIds.has(edge.id);

        return {
          ...edge,
          hidden: false,
          selected: false,
          style: {
            ...edge.style,
            opacity: highlighted ? 1 : 0.06,
            stroke: highlighted ? GRAPH_APPEARANCE.emphasis : GRAPH_APPEARANCE.edgeMuted,
            strokeWidth: highlighted ? GRAPH_APPEARANCE.edgeEmphasisWidth : 1,
          },
          markerEnd:
            typeof edge.markerEnd === "object"
              ? {
                  ...edge.markerEnd,
                  color: highlighted ? GRAPH_APPEARANCE.emphasis : GRAPH_APPEARANCE.edgeMuted,
                }
              : edge.markerEnd,
        };
      }),
    );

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

  const runLayout = useCallback(
    (layoutName: LayoutName) => {
      if (annotationMode || layout.isLocked() || layout.blocked) return;
      if (layout.dirty && !window.confirm(
        "This will replace the current unsaved node arrangement. Continue?",
      )) return;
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
    busy: layout.blocked || layout.locked || Boolean(annotationWorkspace.editor) || annotationWorkspace.gestureActive,
    save: () => layout.save(),
    preserve: () => layout.preserveRecovery(),
    stopRecovery: layout.stopRecovery,
  }), [layout, annotationWorkspace.editor, annotationWorkspace.gestureActive]);

  const formActive = editing || createActive;
  const commands = useWorkspaceCommands({
    annotationMode, nodeLimitReason: nodeLimitReached ? "Free node limit reached" : undefined, blocked: layout.blocked, locked: layout.locked, dirty: layout.dirty && !layout.initialSaveBlocked, saveProtected: formActive || Boolean(annotationWorkspace.editor), ready: flowReady && layout.startupReady,
  }, {
    save: () => {
      if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]') ||
          formActive || annotationWorkspace.editor) {
        setActionMessage("Finish or cancel the current operation first."); return;
      }
      return layout.save();
    }, focusForm, arrange: name => runLayout(name), reset: () => {
      setManualGroup(null);
      if (panel.context) panel.close();
      resetHighlighting();
    },
    fit: () => { void fitCamera({ padding: 0.1, duration: 300 }); },
  });

  useGraphShortcuts({
    workspaceMode: annotationWorkspace.mode,
    annotationGesture: annotationWorkspace.gestureActive,
    annotationEditing: Boolean(annotationWorkspace.editor),
    busy: layout.blocked || layout.isLocked(),
    form: formActive,
    notice: () => setActionMessage("Finish or cancel the current operation first."),
    fallback: event => { if (!moveLocked) groupKeyHandler.current(event); },
    run: action => {
      if (action === "saveLayout") {
        commands.save.run();
      } else if (action === "createNode" || action === "createEdge") {
        commands[action].run();
      } else if (action === "cancelAnnotation") {
        annotationWorkspace.cancel();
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

        if (nodeTypes.length > 0) {
          setNewNodeTypeId(String(nodeTypes[0].id));
        }

        if (edgeTypes.length > 0) {
          setNewEdgeTypeId(String(edgeTypes[0].id));
        }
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
  }, []);

  useEffect(() => {
    const adapterStartedAt = performance.now();
    const elements = toReactFlowElements(graphData);
    const adapterMs = performance.now() - adapterStartedAt;

    const initializationStartedAt = performance.now();
    const renderStartedAt = performance.now();

    setNodes((currentNodes) => {
      // Initial load: apply the selected automatic layout.
      if (currentNodes.length === 0) {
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
    setEdges(elements.edges);
    setSelectedElement("None");
    setSelectedNodeForEdit(null);
    setSelectedEdgeForEdit(null);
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

  async function handleCreateNode() {
    if (nodeLimitReached || isCreatingNode || annotationMode || layout.isLocked()) return;
    const name = newNodeName.trim();
    const nodeTypeId = Number(newNodeTypeId);

    if (!name) {
      setNodeFeedback({ error: "Node name is required" });
      panel.focusField("create-node", "[data-create-name]");
      return;
    }

    if (!Number.isInteger(nodeTypeId) || nodeTypeId <= 0) {
      setNodeFeedback({ error: "Select a valid Node type" });
      panel.focusField("create-node", "select");
      return;
    }

    const properties = propertyRowsToObject(newNodeProperties);

    const focusNext = panel.focusAfterSubmit("create-node");
    setNodeFeedback({});
    setIsCreatingNode(true);

    try {
      await createNode({
        node_type_id: nodeTypeId,
        display_name: name,
        description: newNodeDescription.trim() || null,
        properties,
      });

      refreshPlan();
      await onGraphChanged();

      setNewNodeName("");
      setNewNodeDescription("");
      setNewNodeProperties([]);
      setNodeFeedback({ success: `Node created: ${name}` });
      focusNext();
    } catch (createError) {
      const limit = planLimitMessage(createError);
      if (limit) refreshPlan();
      setNodeFeedback({ error: limit ?? (createError instanceof Error ? createError.message : "Failed to create Node") });
    } finally {
      setIsCreatingNode(false);
    }
  }

  async function handleCreateEdge() {
    if (isCreatingEdge || annotationMode || layout.isLocked()) return;
    const sourceNodeId = Number(newEdgeSourceId);
    const targetNodeId = Number(newEdgeTargetId);
    const edgeTypeId = Number(newEdgeTypeId);

    if (!Number.isInteger(sourceNodeId) || sourceNodeId <= 0) {
      setEdgeFeedback({ error: "Select a valid source Node" });
      panel.focusField("create-edge", "#create-edge-source");
      return;
    }

    if (!Number.isInteger(targetNodeId) || targetNodeId <= 0) {
      setEdgeFeedback({ error: "Select a valid target Node" });
      panel.focusField("create-edge", "#create-edge-target");
      return;
    }

    if (!Number.isInteger(edgeTypeId) || edgeTypeId <= 0) {
      setEdgeFeedback({ error: "Select a valid Edge type" });
      panel.focusField("create-edge", "select");
      return;
    }

    const properties = propertyRowsToObject(newEdgeProperties);

    const focusNext = panel.focusAfterSubmit("create-edge");
    setEdgeFeedback({});
    setIsCreatingEdge(true);

    try {
      await createEdge({
        source_node_id: sourceNodeId,
        target_node_id: targetNodeId,
        edge_type_id: edgeTypeId,
        description: newEdgeDescription.trim() || null,
        properties,
      });

      await onGraphChanged();

      setNewEdgeSourceId("");
      setNewEdgeTargetId("");
      setNewEdgeDescription("");
      setNewEdgeProperties([]);

      setEdgeFeedback({ success: "Edge created" });
      focusNext();
    } catch (createError) {
      setEdgeFeedback({ error: createError instanceof Error ? createError.message : "Failed to create Edge" });
    } finally {
      setIsCreatingEdge(false);
    }
  }

  async function handleUpdateNode() {
    if (annotationMode || layout.isLocked()) return;
    if (!selectedNodeForEdit) {
      return;
    }

    const name = editNodeName.trim();
    const nodeTypeId = Number(editNodeTypeId);

    if (!name) {
      setActionMessage("Node name is required");
      return;
    }

    if (!Number.isInteger(nodeTypeId) || nodeTypeId <= 0) {
      setActionMessage("Select a valid Node type");
      return;
    }

    const properties = propertyRowsToObject(editNodeProperties);

    setIsUpdatingNode(true);

    try {
      await updateNode(selectedNodeForEdit.data.originalId, {
        node_type_id: nodeTypeId,
        display_name: name,
        description: editNodeDescription.trim() || null,
        properties,
      });

      await onGraphChanged();

      setSelectedNodeForEdit(null);
      setActionMessage(`Node updated: ${name}`);
    } catch (updateError) {
      setActionMessage(
        updateError instanceof Error
          ? updateError.message
          : "Failed to update Node",
      );
    } finally {
      setIsUpdatingNode(false);
    }
  }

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
      menuBlocked={surface.dialogOpen || Boolean(deleteState.target) || Boolean(annotationWorkspace.deleteTarget) ||
        Boolean(annotationWorkspace.editor) || annotationWorkspace.gestureActive || Boolean(selectionRectangle) ||
        nodes.some(node => node.dragging) || layout.phase === "recovery"}
      panel={panel} formActive={formActive} exportDiagnostics={diagnosticsRef.current ? exportDiagnostics : undefined}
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
      panel.edit();
    }
  }}>
    <LayoutMessages layout={layout} onRefreshGraph={refreshGraphForLayout} />
    {moveLocked && <button className="move-lock" onClick={() => setMoveLocked(false)}>🔒 Unlock movement</button>}
    {!panel.open && <div className="map-count">{graphData.nodes.length} items　·　{graphData.edges.length} connections</div>}
    <GraphDeleteDialog state={deleteState} onCancel={deletion.cancel}
      onConfirm={() => void deletion.confirm()} onRetry={() => void deletion.retryRefresh()} />
    <AnnotationDeleteDialog workspace={annotationWorkspace} locked={annotationLocked} />
    <WorkspacePanel open={panel.open} mode={panel.mode} view={panel.view} onClose={closePanel} editing={editing}
      inspector={panel.context === "details" && item && <ItemDetails key={item.id} graph={graphData} item={item}
        close={closePanel} edit={panel.edit} remove={handleDeleteNode}
        connect={() => {
          if (!commands.createEdge.enabled) return;
          setNewEdgeSourceId(String(item.id));
          commands.createEdge.run();
        }}
        selectEdge={id => openConnection("e-" + id)}
        branch={() => { handleSelectBranch(); panel.openSearch(undefined, false); }}
        paths={() => { handleHighlightPathsToStart(); panel.openSearch(undefined, false); }} />}
      header={createActive && (panel.view === "create-node" || panel.view === "create-edge") &&
        <CreatePanelTabs view={panel.view} onSelect={view => {
          if (view === "create-node") panel.openCreateNode(undefined, false);
          else panel.openCreateEdge(undefined, false);
        }} />}
      bodies={{
        annotations: <div className="react-flow-toolbar"><AnnotationControls annotations={annotations} workspace={annotationWorkspace} locked={annotationLocked}
          planCeiling={annotationCeiling} dragMode={annotationDragMode} onDragModeChange={setAnnotationDragMode} /></div>,
        "create-node": <div className="react-flow-toolbar">
        <fieldset className="graph-crud-controls" disabled={annotationMode || annotationBusy}>
        <div data-graph-create>
          {nodeLimitReached && <p>{nodeLimitMessage(nodeLimit)}</p>}
          <label>
            Type{" "}
            <select
              value={newNodeTypeId}
              onChange={(event) => setNewNodeTypeId(event.target.value)}
              disabled={layout.locked || isCreatingNode || availableNodeTypes.length === 0}
            >
              {availableNodeTypes.map((nodeType) => (
                <option key={nodeType.id} value={nodeType.id}>
                  {nodeType.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Name{" "}
            <input
              type="text"
              data-create-name
              value={newNodeName}
              onChange={(event) => setNewNodeName(event.target.value)}
              disabled={isCreatingNode}
            />
          </label>

          <label>
            Description{" "}
            <input
              type="text"
              value={newNodeDescription}
              onChange={(event) => setNewNodeDescription(event.target.value)}
              disabled={isCreatingNode}
            />
          </label>

          <div className="react-flow-properties">
            <strong>Properties</strong>

            {newNodeProperties.map((row, index) => (
              <div key={index}>
                <input
                  type="text"
                  placeholder="Key"
                  value={row.key}
                  onChange={(event) => {
                    const value = event.target.value;

                    setNewNodeProperties((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, key: value } : item,
                      ),
                    );
                  }}
                  disabled={isCreatingNode}
                />

                <input
                  type="text"
                  placeholder="Value"
                  value={row.value}
                  onChange={(event) => {
                    const value = event.target.value;

                    setNewNodeProperties((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, value } : item,
                      ),
                    );
                  }}
                  disabled={isCreatingNode}
                />

                <button
                  type="button"
                  onClick={() =>
                    setNewNodeProperties((current) =>
                      current.filter((_, itemIndex) => itemIndex !== index),
                    )
                  }
                  disabled={isCreatingNode}
                >
                  Remove
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setNewNodeProperties((current) => [
                  ...current,
                  { key: "", value: "" },
                ])
              }
              disabled={isCreatingNode}
            >
              Add property
            </button>
          </div>

          <button className="mw-action-primary"
            type="button"
            onClick={() => void handleCreateNode()}
            disabled={nodeLimitReached || layout.locked || isCreatingNode || availableNodeTypes.length === 0}
          >
            {isCreatingNode ? "Creating…" : "Add item"}
          </button>
          <div aria-atomic="true" role="alert">{
            nodeFeedback.error && <span className="error">{nodeFeedback.error}</span>
          }</div>
          <div aria-atomic="true" role="status">{nodeFeedback.success}</div>
        </div>

        </fieldset>
        </div>,
        "create-edge": <div className="react-flow-toolbar">
        <fieldset className="graph-crud-controls" disabled={annotationMode || annotationBusy}>
        <div data-graph-create>

          <NodeSearchSelect
            nodes={graphData.nodes}
            value={newEdgeSourceId}
            inputId="create-edge-source"
            placeholder="Source Node"
            disabled={isCreatingEdge}
            onChange={setNewEdgeSourceId}
          />

          <NodeSearchSelect
            nodes={graphData.nodes}
            value={newEdgeTargetId}
            inputId="create-edge-target"
            placeholder="Target Node"
            disabled={isCreatingEdge}
            onChange={setNewEdgeTargetId}
          />

          <label>
            Type{" "}
            <select value={newEdgeTypeId} onChange={(event) => setNewEdgeTypeId(event.target.value)} disabled={isCreatingEdge}>
              {availableEdgeTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </select>
          </label>

          <input
            type="text"
            aria-label="Description"
            placeholder="Description"
            value={newEdgeDescription}
            onChange={(event) => setNewEdgeDescription(event.target.value)}
            disabled={isCreatingEdge}
          />

          <div className="react-flow-properties">
            <strong>Properties</strong>

            {newEdgeProperties.map((row, index) => (
              <div key={index}>
                <input
                  type="text"
                  placeholder="Key"
                  value={row.key}
                  onChange={(event) => {
                    const value = event.target.value;

                    setNewEdgeProperties((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, key: value } : item,
                      ),
                    );
                  }}
                  disabled={isCreatingEdge}
                />

                <input
                  type="text"
                  placeholder="Value"
                  value={row.value}
                  onChange={(event) => {
                    const value = event.target.value;

                    setNewEdgeProperties((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, value } : item,
                      ),
                    );
                  }}
                  disabled={isCreatingEdge}
                />

                <button
                  type="button"
                  onClick={() =>
                    setNewEdgeProperties((current) =>
                      current.filter((_, itemIndex) => itemIndex !== index),
                    )
                  }
                  disabled={isCreatingEdge}
                >
                  Remove
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setNewEdgeProperties((current) => [
                  ...current,
                  { key: "", value: "" },
                ])
              }
              disabled={isCreatingEdge}
            >
              Add property
            </button>
          </div>

          <button className="mw-action-primary"
            type="button"
            onClick={() => void handleCreateEdge()}
            disabled={
              layout.locked || isCreatingEdge ||
              graphData.nodes.length === 0 ||
              availableEdgeTypes.length === 0
            }
          >
            {isCreatingEdge ? "Creating..." : "Add connection"}
          </button>
          <div aria-atomic="true" role="alert">{
            edgeFeedback.error && <span className="error">{edgeFeedback.error}</span>
          }</div>
          <div aria-atomic="true" role="status">{edgeFeedback.success}</div>
        </div>

        </fieldset>

      </div>,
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
                {nodeType}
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
                {edgeType}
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

          <div hidden={!editing} className="react-flow-edit-panel">
        {selectedNodeForEdit && (
          <div>
            <strong>Edit item</strong>

            <select
              value={editNodeTypeId}
              onChange={(event) => setEditNodeTypeId(event.target.value)}
            >
              {availableNodeTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={editNodeName}
              onChange={(event) => setEditNodeName(event.target.value)}
              placeholder="Name"
            />

            <input
              type="text"
              value={editNodeDescription}
              onChange={(event) => setEditNodeDescription(event.target.value)}
              placeholder="Description"
            />

            <div>
              <strong>Properties</strong>

              {editNodeProperties.map((row, index) => (
                <div key={index}>
                  <input
                    type="text"
                    value={row.key}
                    placeholder="Key"
                    onChange={(event) => {
                      const value = event.target.value;

                      setEditNodeProperties((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, key: value } : item,
                        ),
                      );
                    }}
                  />

                  <input
                    type="text"
                    value={row.value}
                    placeholder="Value"
                    onChange={(event) => {
                      const value = event.target.value;

                      setEditNodeProperties((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, value } : item,
                        ),
                      );
                    }}
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setEditNodeProperties((current) =>
                        current.filter((_, itemIndex) => itemIndex !== index),
                      )
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}

              <button
                type="button"
                onClick={() =>
                  setEditNodeProperties((current) => [
                    ...current,
                    { key: "", value: "" },
                  ])
                }
              >
                Add property
              </button>
              <button className="mw-action-primary"
                type="button"
                onClick={() => void handleUpdateNode()}
                disabled={layout.locked || isUpdatingNode || isDeletingNode}
              >
                {isUpdatingNode ? "Saving..." : "Save changes"}
              </button>

              <button className="mw-action-danger"
                type="button"
                onClick={() => void handleDeleteNode()}
                disabled={layout.locked || isUpdatingNode || isDeletingNode}
              >
                {isDeletingNode ? "Deleting..." : "Delete item"}
              </button>
            </div>
          </div>
        )}
        {selectedEdgeForEdit && (
          <div>
            <strong>Edit connection</strong>

            <select
              value={editEdgeSourceId}
              onChange={(event) => setEditEdgeSourceId(event.target.value)}
            >
              {graphData.nodes.map((node) => (
                <option key={node.id} value={node.id}>
                  {node.label}
                </option>
              ))}
            </select>

            <select
              value={editEdgeTargetId}
              onChange={(event) => setEditEdgeTargetId(event.target.value)}
            >
              {graphData.nodes.map((node) => (
                <option key={node.id} value={node.id}>
                  {node.label}
                </option>
              ))}
            </select>

            <select
              value={editEdgeTypeId}
              onChange={(event) => setEditEdgeTypeId(event.target.value)}
            >
              {availableEdgeTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={editEdgeDescription}
              onChange={(event) => setEditEdgeDescription(event.target.value)}
              placeholder="Description"
            />

            <div>
              <strong>Properties</strong>

              {editEdgeProperties.map((row, index) => (
                <div key={index}>
                  <input
                    type="text"
                    value={row.key}
                    placeholder="Key"
                    onChange={(event) => {
                      const value = event.target.value;

                      setEditEdgeProperties((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, key: value } : item,
                        ),
                      );
                    }}
                  />

                  <input
                    type="text"
                    value={row.value}
                    placeholder="Value"
                    onChange={(event) => {
                      const value = event.target.value;

                      setEditEdgeProperties((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, value } : item,
                        ),
                      );
                    }}
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setEditEdgeProperties((current) =>
                        current.filter((_, itemIndex) => itemIndex !== index),
                      )
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}

              <button
                type="button"
                onClick={() =>
                  setEditEdgeProperties((current) => [
                    ...current,
                    { key: "", value: "" },
                  ])
                }
              >
                Add property
              </button>

              <button className="mw-action-primary"
                type="button"
                onClick={() => void handleUpdateEdge()}
                disabled={layout.locked || isUpdatingEdge || isDeletingEdge}
              >
                {isUpdatingEdge ? "Saving..." : "Save changes"}
              </button>

              <button className="mw-action-danger"
                type="button"
                onClick={() => void handleDeleteEdge()}
                disabled={layout.locked || isUpdatingEdge || isDeletingEdge}
              >
                {isDeletingEdge ? "Deleting..." : "Delete connection"}
              </button>
            </div>
          </div>
        )}
      </div>

      </>,
      }} />

    <div className="react-flow-workspace">
      {layout.startupReady && graphData.nodes.length === 0 && !annotationMode && <div className="first-run-hint">
        <p>Your workspace is ready. Start with your first item.</p>
        <button type="button" onClick={event => focusForm("createNode", event.currentTarget)}>Create your first item</button>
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
          if (moveLocked && event.key.startsWith("Arrow") && !annotationMode) {
            event.stopPropagation();
            return;
          }
          if (event.key !== "Enter" || annotationMode || isLayoutLocked() || event.metaKey || event.ctrlKey) return;
          const target = (event.target as Element).closest<HTMLElement>(".react-flow__node, .react-flow__edge");
          if (!target) return;
          event.preventDefault();
          event.stopPropagation();
          const node = nodes.find(candidate => candidate.id === target.dataset.id);
          if (node) {
            handleNodeClick(node, event);
            panel.openDetails(target);
          } else if (target.dataset.id) openConnection(target.dataset.id, target);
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
          nodes={interactionNodes}
          nodesDraggable={!moveLocked && !annotationMode && !layout.locked && !deleteState.target}
          elementsSelectable={!annotationMode}
          nodesFocusable={!annotationMode}
          edgesFocusable={!annotationMode}
          edges={annotationMode ? annotationEdges : previewEdges}
          nodeTypes={reactFlowNodeTypes}
          edgeTypes={reactFlowEdgeTypes}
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
            if (annotationMode || isLayoutLocked()) return;
            handleNodeClick(node, event);
            if (!event.ctrlKey && !event.metaKey && activeBranch?.anchorId !== node.id) {
              panel.openDetails(event.currentTarget as HTMLElement);
            }
          }}
          onEdgeClick={(event, edge) => openConnection(edge.id, event.currentTarget as HTMLElement)}
          onPaneClick={annotationMode ? undefined : () => {
            if (panel.context) panel.close();
            resetHighlighting();
          }}
          onInit={(instance) => {
            instanceRef.current = instance;
            setFlowReady(true);
          }}
          onMoveEnd={camera.moved}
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
