import {inDemo} from "../demo/mode.ts"
import { ApiError } from "../auth/http.ts";
import { useLayoutHistory } from "./useLayoutHistory.ts";
import { layoutLimitMessage, planLimitMessage, useEntitlements } from "../auth/entitlements.ts";
import { readActiveLayout, writeActiveLayout, removeActiveLayout, removeViewport } from "./workspacePreferences.ts";
import { selectStartupLayout } from "./startupLayout.ts";
import { annotationSnapshot, type Annotation } from "../shared/annotations.ts";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { createInitialLayout, createLayout, deleteLayout, fetchLayout, fetchLayouts, saveLayout, updateLayout } from "../shared/layoutApi.ts";
import {
  graphNodesReady, workspaceIsDirty, workspaceSnapshot, restoreWorkspace, restoreLayoutPositions,
  type LayoutDetail, type WorkspaceSnapshot, type SavedLayout,
} from "../shared/persistentLayouts.ts";
import type { ReactFlowNode } from "./adapter";
import type { LayoutDiagnostics } from "./layoutDiagnostics";
import {
  checkStartupRecovery,
} from "./layoutRecoveryStartup.ts";


import type {
  LayoutRecoveryRecord,
} from "./layoutRecovery.ts";
import { LayoutRecoveryController } from "./layoutRecoveryController.ts";
import { createRecoveryRecord } from "./layoutRecovery.ts";

interface Options {
  nodes: ReactFlowNode[];
  annotations: Annotation[];
  setAnnotations: Dispatch<SetStateAction<Annotation[]>>;
  // Drawing, moving, resizing and uncommitted text editing block persistence.
  annotationBusy?: boolean;
  metadataEditing?: boolean;
  nodeIds: number[];
  recoveryScope: string | null;
  setNodes: Dispatch<SetStateAction<ReactFlowNode[]>>;
  fallback: () => ReactFlowNode[];
  graphBusy: boolean;
  onRestored: () => void;
  onSwitched: () => void;
  diagnostics?: LayoutDiagnostics | null;
}

type Phase =
  | "loading"
  | "recovery"
  | "ready"
  | "saving"
  | "switching"
  | "managing"
  | "load-error";

export function usePersistentLayout(options: Options) {
  const [cameraTransition, setCameraTransition] = useState({ generation: 0, preserve: false });
  const [phase, setPhase] = useState<Phase>("loading");
  const [startupReady, setStartupReady] = useState(false);
  const [layouts, setLayouts] = useState<SavedLayout[]>([]);
  const [active, setActive] = useState<SavedLayout | null>(null);
  const { plan, refresh: refreshPlan } = useEntitlements();
  const layoutCreationBlocked = plan && plan.usage.layouts >= plan.limits.layouts
    ? layoutLimitMessage(plan.limits.layouts)
    : plan?.limits.annotations_per_layout != null && options.annotations.length > plan.limits.annotations_per_layout
      ? `New layouts allow up to ${plan.limits.annotations_per_layout} annotations.` : "";
  const initialSaveBlocked = !active && Boolean(layoutCreationBlocked);
  const [saved, setSaved] = useState<WorkspaceSnapshot | null>(null);
  const [epoch, setEpoch] = useState(0);
  const [conflict, setConflict] = useState(false);
  const [recovered, setRecovered] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [cleanup, setCleanup] = useState<{id:number|null} | null>(null);
  const [loadRetry, setLoadRetry] = useState<number | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const scheduled = useRef(false);
  function resetHistory() {
    setEpoch(value => value+1);
    setConflict(false);
    setRecovered(false);
    setSaveFailed(false);
    scheduled.current = false;
  }
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState<{ layouts: SavedLayout[]; layout: LayoutDetail | null; notice: string } | null>(null);
  const [recoveryOffer, setRecoveryOffer] =
    useState<LayoutRecoveryRecord | null>(null);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const latest = useRef(options);
  const inFlight = useRef(false);
  const alive = useRef(true);
  const lockedRef = useRef(true);
  const recoveryControllerRef =
    useRef<LayoutRecoveryController | null>(null);
  useEffect(() => {
  const controller = new LayoutRecoveryController({
    debounceMs: 500,
    onError: () => {
      setStorageError("Local recovery couldn’t be written. Save to keep your changes.");
    },
  });

  recoveryControllerRef.current = controller;

  return () => {
    controller.dispose();

    if (recoveryControllerRef.current === controller) {
      recoveryControllerRef.current = null;
    }
  };
}, []);
  useLayoutEffect(() => {
    latest.current = options;
    lockedRef.current = phase !== "ready" || inFlight.current;
  });
  const isLocked = useCallback(() => lockedRef.current, []);
  const { setNodes } = options;

  const ready = graphNodesReady(options.nodes, options.nodeIds);
  const dragging = options.nodes.some((node) => node.dragging);
  const dirty = useMemo(() => {
  const startedAt = performance.now();

  const result = workspaceIsDirty(options.nodes, options.annotations, saved);

  options.diagnostics?.record({
    kind: "dirty-check",
    atMs: startedAt,
    durationMs: performance.now() - startedAt,
    nodeCount: options.nodes.length,
    result: result ? "dirty" : "clean",
  });

  return result;
}, [options.nodes, options.annotations, saved, options.diagnostics]);
  const blocked = phase !== "ready" || options.graphBusy || dragging || Boolean(options.annotationBusy) || !ready;
  const history = useLayoutHistory(options.nodes, options.annotations, startupReady && !blocked && !options.metadataEditing, epoch,
    (nodes, annotations) => {
      options.setNodes(nodes);
      options.setAnnotations(annotations);
    });
  useEffect(() => {
    const diagnostics = options.diagnostics;

    if (!diagnostics) return;

    const reasons: string[] = [];

    if (phase !== "ready") {
      reasons.push(`phase:${phase}`);
    }

    if (options.graphBusy) {
      reasons.push("graph-busy");
    }

    if (options.annotationBusy) reasons.push("annotation-busy");

    if (dragging) {
      reasons.push("dragging");
    }

    if (!ready) {
      reasons.push("graph-not-ready");
    }

    diagnostics.record({
      kind: "layout-phase",
      atMs: performance.now(),
      phase,
      nodeCount: options.nodes.length,
    });

    diagnostics.record({
      kind: "layout-blocked",
      atMs: performance.now(),
      phase,
      reasons,
      result: reasons.length > 0 ? "blocked" : "available",
    });
  }, [
    phase,
    options.nodes.length,
    options.graphBusy,
    options.annotationBusy,
    dragging,
    ready,
    options.diagnostics,
  ]);

  useEffect(() => {
    alive.current = true;
    const controller = new AbortController();
    let cancelled = false;
    void (async () => {
      try {
        const owned = await fetchLayouts(controller.signal);
        const scope = latest.current.recoveryScope;
        const selection = selectStartupLayout(owned, readActiveLayout(scope));
        const layout = selection.layout ? await fetchLayout(selection.layout.id, controller.signal) : null;
        if (!cancelled) {
          if (!layout && selection.stale) removeActiveLayout(scope);
          setPending({ layouts: owned, layout, notice: selection.notice });
        }
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Failed to load layouts");
          setPhase("load-error");
        }
      }
    })();
    return () => { cancelled = true; alive.current = false; controller.abort(); };
  }, [attempt]);

useEffect(() => {
  if (!pending || !ready) return;

  let cancelled = false;

  const startup = pending;
  const scope = options.recoveryScope;

  async function initializeLayout() {
    let offer: LayoutRecoveryRecord | null = null;

    if (scope !== null) {
      const layoutId = startup.layout?.id ?? null;

      const result = await checkStartupRecovery(
        () => {
          const controller = recoveryControllerRef.current;

          if (!controller) {
            return Promise.reject(
              new Error("Recovery controller unavailable"),
            );
          }

          return controller.read(scope, layoutId);
        },
        scope,
        layoutId,
        latest.current.nodeIds,
        startup.layout?.positions ?? [],
        startup.layout?.annotations ?? [],
        startup.layout?.updated_at,
      );

      if (result.status === "available") {
        offer = result.record;
      } else if (!cancelled && result.status === "unavailable") {
        setStorageError("Local recovery couldn’t be read. The saved layout is open.");
      } else if (!cancelled && result.status === "incompatible" && result.reason !== "wrong-scope") {
        setStorageError("Local changes don’t match this layout. The saved layout is open.");
        if (result.reason === "invalid" || result.reason === "changed-annotations") {
          await recoveryControllerRef.current?.clear(scope, layoutId).catch(()=>setCleanup({id:layoutId}));
        }
      }
    }

    if (cancelled) return;

    if (startup.layout) {
      const positions = startup.layout.positions;
      const fallback = latest.current.fallback();

      setNodes((nodes) =>
        restoreLayoutPositions(nodes, positions, fallback),
      );

      latest.current.setAnnotations(annotationSnapshot(startup.layout.annotations));
      setActive(startup.layout);
      writeActiveLayout(scope, startup.layout.id);
      setSaved({ positions, annotations: annotationSnapshot(startup.layout.annotations) });
      latest.current.onRestored();
    } else {
      latest.current.setAnnotations([]);
      setActive(null);
      setSaved(null);
    }

    setRecoveryOffer(offer);
    setLayouts(startup.layouts);
    setNotice(startup.notice);
    setPending(null);

    if (offer) {
      setPhase("recovery");
      setStartupReady(false);
    } else {
      setPhase("ready");
      setStartupReady(true);
    }
  }

  void initializeLayout();

  return () => {
    cancelled = true;
  };
}, [pending, ready, options.recoveryScope, setNodes]);

  useEffect(() => {
    if (inDemo || !dirty || phase === "loading" || phase === "load-error") return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, phase]);

  useEffect(() => {
    const scope = options.recoveryScope;
    const controller = recoveryControllerRef.current;

    if (
      !controller ||
      !scope ||
      !active ||
      !saved ||
      !startupReady ||
      phase !== "ready" ||
      !ready ||
      dragging ||
      options.annotationBusy ||
      options.graphBusy
    ) {
      return;
    }

    if (!dirty) {
      if (scheduled.current) {
        scheduled.current = false;
        void controller.clear(scope, active?.id ?? null).catch(() => setCleanup({id:active?.id ?? null}));
      }
      return;
    }

    try {
      const ids = new Set(options.nodes.map(n=>n.data.originalId));
      const record = createRecoveryRecord(
        scope,
        active?.id ?? null,
        options.nodes,
        saved?.positions.filter(p=>ids.has(p.node_id)) ?? [],
        new Date().toISOString(),
        options.annotations,
        saved?.annotations ?? [],
        active?.updated_at,
      );

      const generation = controller.getGeneration(
        scope,
        active?.id ?? null,
      );

      scheduled.current = true;
      controller.schedule(record, generation);
      return () => controller.cancelScheduled(scope, active?.id ?? null);
    } catch (cause) {
      console.warn(
        "Failed to prepare layout recovery snapshot:",
        cause,
      );
    }
  }, [
    options.recoveryScope,
    options.nodes,
    options.annotations,
    options.annotationBusy,
    options.graphBusy,
    active,
    saved,
    startupReady,
    phase,
    ready,
    dirty,
    dragging,
  ]);

  function remember(accepted: SavedLayout) {
    setLayouts((previous) => {
      const rest = previous.filter((layout) => layout.id !== accepted.id).map((layout) =>
        accepted.is_default ? { ...layout, is_default: false } : layout);
      return [...rest, accepted].sort((a, b) => a.id - b.id);
    });
  }

  function acceptSnapshot(accepted: LayoutDetail) {
    if (accepted.id !== active?.id) setCameraTransition((previous) => ({ generation: previous.generation + 1, preserve: true }));
    resetHistory();
    remember(accepted);
    setActive(accepted);
    writeActiveLayout(latest.current.recoveryScope, accepted.id);
    setSaved({ positions: accepted.positions, annotations: annotationSnapshot(accepted.annotations) });
    latest.current.setAnnotations(annotationSnapshot(accepted.annotations));
  }

  function applyLayout(accepted: LayoutDetail) {
    const fallback = latest.current.fallback();
    const restored = restoreWorkspace(latest.current.nodes, accepted, fallback);
    latest.current.setNodes(restored.nodes);
    acceptSnapshot(accepted);
    setCameraTransition((previous) => ({ generation: previous.generation + 1, preserve: false }));
    latest.current.onSwitched();
    latest.current.onRestored();
  }

  async function operate(nextPhase: Phase, action: () => Promise<void>): Promise<boolean> {
    const current = latest.current;
    if (lockedRef.current || current.graphBusy || current.annotationBusy || current.nodes.some((node) => node.dragging) ||
        !graphNodesReady(current.nodes, current.nodeIds)) return false;
    // A synchronous lock covers the gap before React renders the busy state.
    inFlight.current = true;
    lockedRef.current = true;
    setPhase(nextPhase);
    setLoadRetry(null);
    setError("");
    setNotice("");
    try {
      await action();
      return alive.current;
    } catch (cause) {
      if (cause instanceof ApiError && [412, 428].includes(cause.status)) setConflict(true);
      const limit = planLimitMessage(cause);
      if (limit) refreshPlan();
      if (alive.current) setError(limit ?? (cause instanceof Error ? cause.message : "Layout operation failed"));
      return false;
    } finally {
      inFlight.current = false;
      if (alive.current) { lockedRef.current = false; setPhase("ready"); }
    }
  }

  async function clearLocalRecovery(
    layoutId: number | null,
    requireSuccess = false,
  ): Promise<void> {
    const controller = recoveryControllerRef.current;
    const scope = latest.current.recoveryScope;

    if (!controller || !scope) return;

    try {
      await controller.clear(scope, layoutId);
      setCleanup(old=>old?.id===layoutId ? null : old);
      setStorageError("");
    } catch {
      setCleanup({id:layoutId});
      if (requireSuccess) throw Error("Couldn’t clear local recovery. Your changes are still here.");
    }
  }

  async function persistCurrent() {
    const current = latest.current;
    const { positions, annotations } = workspaceSnapshot(current.nodes, current.annotations);
    const previousLayoutId = active?.id ?? null;

    let accepted: LayoutDetail;
    try {
      accepted = active
        ? await saveLayout(active.id, positions, annotations, active.updated_at)
        : await createInitialLayout(positions, annotations);
    } catch (cause) {
      setSaveFailed(!(cause instanceof ApiError && [412, 428].includes(cause.status)));
      throw cause;
    }

    if (!active) refreshPlan();

    // Server save succeeded. Invalidate the old local recovery.
    await clearLocalRecovery(previousLayoutId);

    if (alive.current) acceptSnapshot(accepted);
  }

  function save(): Promise<boolean> {
    if (conflict || initialSaveBlocked) return Promise.resolve(false);
    return operate("saving", persistCurrent);
  }

  function saveAsNew(name: string): Promise<boolean> {
    if (layoutCreationBlocked) return Promise.resolve(false);
    return operate("saving", async () => {
      const previousLayoutId = active?.id ?? null;

      const workspace = workspaceSnapshot(latest.current.nodes, latest.current.annotations);
      const accepted = await createLayout(name.trim(), workspace.positions, workspace.annotations);
      refreshPlan();

      await clearLocalRecovery(previousLayoutId);

      if (alive.current) {
        acceptSnapshot(accepted);
        latest.current.onSwitched();
        setNotice(inDemo ? "New layout saved in this tab only" : "New layout saved");
      }
    });
  }

  function switchTo(
    id: number,
    choice: "save" | "discard" | "cancel",
  ): Promise<boolean> {
    if (choice === "cancel" || (choice === "save" && (conflict || initialSaveBlocked))) return Promise.resolve(false);
    if (id === active?.id) return Promise.resolve(true);

    return operate("switching", async () => {
      const previousLayoutId = active?.id ?? null;

      if (choice === "save") {
        await persistCurrent();
      }

      if (!alive.current) return;

      let accepted: LayoutDetail;
      try { accepted = await fetchLayout(id); }
      catch (cause) { setLoadRetry(id); throw cause; }

      // Fetch success is required before discarding
      // the current unsaved canvas.
      if (!alive.current) return;

      if (choice === "discard") {
        await clearLocalRecovery(previousLayoutId, true);
      }

      if (alive.current) {
        applyLayout(accepted);
        setNotice("Layout opened");
      }
    });
  }

  function rename(name: string): Promise<boolean> {
    if (!active) return Promise.resolve(false);
    return operate("managing", async () => {
      const accepted = await updateLayout(active.id, { name: name.trim() }, active.updated_at);
      if (alive.current) {
        remember(accepted);
        setActive(accepted);
        setNotice("Layout renamed");
      }
    });
  }

  function setDefault(): Promise<boolean> {
    if (!active) return Promise.resolve(false);
    return operate("managing", async () => {
      const accepted = await updateLayout(active.id, { is_default: true }, active.updated_at);
      if (alive.current) {
        remember(accepted);
        setActive(accepted);
        setNotice("Default layout updated");
      }
    });
  }

  const defaultLayout = layouts.find((layout) => layout.is_default);
  const canDelete = active !== null && !active.is_default && layouts.length > 1 && Boolean(defaultLayout);

  function deleteActive(): Promise<boolean> {
    if (!canDelete || !active || !defaultLayout) return Promise.resolve(false);
    return operate("managing", async () => {
      // Fetch the destination first: a load failure must not delete the current
      // layout and leave the user with no usable destination on the canvas.
      const destination = await fetchLayout(defaultLayout.id);
      if (!alive.current) return;
      const deletedLayoutId = active.id;

      await deleteLayout(deletedLayoutId, active.updated_at);
      refreshPlan();
      await clearLocalRecovery(deletedLayoutId);

      if (alive.current) {
        setLayouts((previous) => previous.filter((layout) => layout.id !== active.id));
        removeViewport(latest.current.recoveryScope, deletedLayoutId);
        applyLayout(destination);
        setNotice("Layout deleted; default layout opened");
      }
    });
  }

  function discard(): Promise<boolean> {
    if (blocked || lockedRef.current || saved === null) {
      return Promise.resolve(false);
    }

    const savedWorkspace = saved;
    const savedPositions = saved.positions;
    const currentLayoutId = active?.id ?? null;

    return operate("managing", async () => {
      await clearLocalRecovery(currentLayoutId, true);

      if (!alive.current) return;

      const fallback = latest.current.fallback();

      const restored = restoreWorkspace(latest.current.nodes, savedWorkspace, fallback);
      resetHistory();
      latest.current.setNodes(restored.nodes);
      latest.current.setAnnotations(restored.annotations);

      const ids = new Set(
        savedPositions.map((position) => position.node_id),
      );

      const hasMissing = latest.current.nodes.some(
        (node) => !ids.has(node.data.originalId),
      );

      setNotice(
        hasMissing
          ? "Saved workspace restored. New nodes still need saving."
          : "Saved workspace restored",
      );

      latest.current.onRestored();
    });
  }


  function restoreRecovery(): void {
  if (
    phase !== "recovery" ||
    !recoveryOffer ||
    !options.recoveryScope ||
    recoveryBusy
  ) {
    return;
  }

  const fallback = latest.current.fallback();

  latest.current.setNodes((nodes) =>
    restoreLayoutPositions(
      nodes,
      recoveryOffer.positions,
      fallback,
    ),
  );

  latest.current.setAnnotations(annotationSnapshot(recoveryOffer.annotations));
  setRecoveryOffer(null);
  setError("");
  resetHistory();
  setRecovered(true);
  setNotice("");
  setPhase("ready");
  setStartupReady(true);

  latest.current.onRestored();
}

async function discardRecovery(): Promise<void> {
  if (
    phase !== "recovery" ||
    !recoveryOffer ||
    !options.recoveryScope ||
    recoveryBusy
  ) {
    return;
  }

  setRecoveryBusy(true);
  setError("");

  try {
    const controller = recoveryControllerRef.current;

    if (!controller) {
      throw new Error("Recovery controller unavailable");
    }

    await controller.clear(
      options.recoveryScope,
      recoveryOffer.layoutId,
    );

    if (!alive.current) return;

    setRecoveryOffer(null);
    setNotice("Local recovery discarded");
    setError("");
    setPhase("ready");
    setStartupReady(true);
  } catch (cause) {
    if (alive.current) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Failed to discard local recovery",
      );
    }
  } finally {
    if (alive.current) {
      setRecoveryBusy(false);
    }
  }
}

  return {
    stopRecovery: () => {
      recoveryControllerRef.current?.dispose();
      recoveryControllerRef.current = null;
    },
    preserveRecovery: async () => {
      const current = latest.current;
      const controller = recoveryControllerRef.current;
      // Explicit account teardown can preserve an initial layout too; never overwrite a recovery offer.
      if (!dirty) return;
      if (!controller || !current.recoveryScope || phase !== "ready" || !ready || current.annotationBusy || current.graphBusy)
        throw new Error("Local recovery unavailable");
      const ids = new Set(current.nodeIds);
      const record = createRecoveryRecord(current.recoveryScope, active?.id ?? null, current.nodes,
        saved?.positions.filter(p=>ids.has(p.node_id)) ?? [], new Date().toISOString(), current.annotations, saved?.annotations ?? [], active?.updated_at);
      controller.schedule(record);
      await controller.flush(current.recoveryScope, active?.id ?? null);
    },
    async createdPosition(id: number) {
      const current = latest.current;
      if (!active) {
        const positions = current.nodes.map(n=>n.position);
        const point = { node_id:id, x:positions.length ? Math.max(...positions.map(p=>p.x))+300 : -70,
          y:positions.length ? Math.min(...positions.map(p=>p.y)) : -29.5 };
        // Bootstrap Main only for the very first item. Never save a working snapshot here.
        if (!positions.length && !current.annotations.length && !initialSaveBlocked) {
          const existing = await fetchLayouts();
          const main = existing[0] ? await fetchLayout(existing[0].id) : await createInitialLayout([point], []);
          if (!main.positions.some(p=>p.node_id===id)) throw Error("Missing initial position");
          acceptSnapshot(main);
          refreshPlan();
        }
        return point;
      }
      const layout = await fetchLayout(active.id);
      const point = layout.positions.find(p=>p.node_id===id);
      if (!point) throw Error("Missing item position");
      setSaved(previous => previous && {...previous, positions:[
        ...previous.positions.filter(p=>p.node_id!==id), point,
      ]});
      return point;
    },
    active, layouts, dirty, phase, startupReady, cameraTransition,
    history, conflict, saveFailed, loadRetry, recovered:recovered && dirty, storageError, cleanup,
    dismissRecovery: () => setRecovered(false),
    dismissNotice: () => { setNotice(""); setStorageError(""); setError(""); },
    retryCleanup: async () => {
      if (!cleanup) return;
      await clearLocalRecovery(cleanup.id);
      if (dirty && cleanup.id===active?.id) setSaved(base=>base && {...base});
    },
    reload: () => operate("switching", async () => {
      if (!active) return;
      const fresh = await fetchLayout(active.id);
      await clearLocalRecovery(active.id, true);
      if (alive.current) applyLayout(fresh);
    }),
    savedAnnotationCount: saved?.annotations.length ?? 0,
    recoveryOffer,
    recoveryBusy,
    restoreRecovery,
    discardRecovery,
    error, notice, blocked,
    locked: phase !== "ready", isLocked, save, discard, saveAsNew, switchTo, rename, setDefault, deleteActive,
    layoutCreationBlocked, initialSaveBlocked, canDelete, canDiscard: active !== null && dirty && !blocked,
    clearError: () => setError(""),
    retry: () => {
      if (!inFlight.current) {
        lockedRef.current = true;
        setPhase("loading");
        setError("");
        setAttempt((value) => value + 1);
      }
    },
  };
}
