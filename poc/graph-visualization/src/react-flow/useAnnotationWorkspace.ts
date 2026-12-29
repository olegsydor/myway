import { useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { ANNOTATION_LIMIT, annotationSnapshot, type Annotation, type ShapeAnnotation, type TextAnnotation } from "../shared/annotations.ts";
import { finishRectangle, rectanglePreview, textMovePreview, type AnnotationTool, type Point, type RectangleGesture, type ResizeHandle, type WorkspaceMode } from "./annotationInteraction.ts";

import type { Origins } from "./annotationMove.ts";

interface Options {
  moveItems?: (origins: Origins, dx: number, dy: number, group?: symbol) => void;
  annotations: Annotation[];
  setAnnotations: Dispatch<SetStateAction<Annotation[]>>;
  locked: boolean;
  creationLimit?: number;
  toGraph: (point: Point) => Point;
  onBusy: (busy: boolean) => void;
  onEnterAnnotation: () => void;
}
interface Capture {
  hasPointerCapture(id: number): boolean;
  releasePointerCapture(id: number): void;
  setPointerCapture(id: number): void;
}
export interface AnnotationPointer {
  pointerId: number; button: number; isPrimary?: boolean; clientX: number; clientY: number;
  altKey?: boolean;
  currentTarget: Capture; preventDefault(): void; stopPropagation(): void;
}
type ActiveGesture = (RectangleGesture | { kind: "move-text"; start: Point; original: TextAnnotation }) & { origins?: Origins; pointerId: number; capture: Capture };
export interface TextEdit { annotation: TextAnnotation; isNew: boolean }

export function useAnnotationWorkspace(options: Options) {
  const [armed, setArmed] = useState<string | null>(null);
  const [moving, setMoving] = useState<Origins | null>(null);
  const [mode, setMode] = useState<WorkspaceMode>("graph");
  const [tool, setTool] = useState<AnnotationTool>("select");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preview, setPreview] = useState<Annotation | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [editor, setEditor] = useState<TextEdit | null>(null);
  const clipboard = useRef<{ source: Annotation; offset: number } | null>(null);
  const editorRef = useRef<TextEdit | null>(null);
  const composing = useRef(false);
  const latest = useRef(options);
  const modeRef = useRef(mode);
  const toolRef = useRef(tool);
  const selectedRef = useRef(selectedId);
  const deleteRef = useRef(deleteId);
  const keyboardMove = useRef<{ group: symbol; original: ShapeAnnotation; origins: Origins; dx: number; dy: number } | null>(null);
  const gesture = useRef<ActiveGesture | null>(null);
  useLayoutEffect(() => { latest.current = options; });

  const selected = options.annotations.find((annotation) => annotation.id === selectedId) ?? null;
  const deleteTarget = options.annotations.find((annotation) => annotation.id === deleteId) ?? null;
  function arm(id: string | null) {
    if (keyboardMove.current) {
      keyboardMove.current = null;
      setMoving(null);
    }
    setArmed(id);
  }
  function select(id: string | null) { arm(null); selectedRef.current = id; setSelectedId(id); }
  function chooseTool(next: AnnotationTool) { toolRef.current = next; setTool(next); }
  function release() {
    const active = gesture.current;
    arm(null); setMoving(null);
    gesture.current = null;
    setPreview(null);
    latest.current.onBusy(false);
    if (active?.capture.hasPointerCapture(active.pointerId)) active.capture.releasePointerCapture(active.pointerId);
  }
  function closeEditor() {
    editorRef.current = null; composing.current = false; setEditor(null);
    latest.current.onBusy(false); chooseTool("select");
  }
  function cancel() { release(); closeEditor(); setError(""); }
  function reset() {
    clipboard.current = null;
    cancel(); select(null); deleteRef.current = null; setDeleteId(null); setError("");
  }
  function switchMode(next: WorkspaceMode) {
    if (latest.current.locked || deleteRef.current || next === modeRef.current) return;
    if (!commitText()) return;
    reset();
    if (next === "annotation") latest.current.onEnterAnnotation();
    modeRef.current = next;
    setMode(next);
  }
  function creationLimit() {
    return Math.min(ANNOTATION_LIMIT, latest.current.creationLimit ?? ANNOTATION_LIMIT);
  }
  // The snapshot stays in this Annotate session and never enters the OS clipboard.
  function clipboardCommand(command: "copy" | "paste"): boolean {
    const current = latest.current;
    if (current.locked || gesture.current || editorRef.current || deleteRef.current ||
        modeRef.current !== "annotation" || toolRef.current !== "select") return false;
    if (command === "copy") {
      const source = current.annotations.find(item => item.id === selectedRef.current);
      if (!source) return false;
      clipboard.current = { source: { ...source }, offset: 0 };
      return true;
    }
    const buffer = clipboard.current;
    if (!buffer) return false;
    if (current.annotations.length >= creationLimit()) {
      setError(`This layout has reached its limit of ${creationLimit()} annotations.`);
      return true;
    }
    const { source } = buffer;
    buffer.offset += 100;
    const copy = { ...source, id: crypto.randomUUID(),
      x: source.x + buffer.offset, y: source.y + buffer.offset };
    current.setAnnotations(items => annotationSnapshot([...items, copy]));
    select(copy.id);
    setError("");
    return true;
  }
  function setActiveTool(next: AnnotationTool) {
    if (latest.current.locked || deleteRef.current || modeRef.current !== "annotation") return;
    if (next !== "select" && latest.current.annotations.length >= creationLimit()) return;
    if (!commitText()) return;
    cancel(); chooseTool(next); setError("");
  }
  function openEditor(annotation: TextAnnotation, isNew: boolean) {
    const draft = { annotation: { ...annotation }, isNew };
    editorRef.current = draft; setEditor(draft); setError("");
    select(isNew ? null : annotation.id); latest.current.onBusy(true);
  }
  function editText(id: string) {
    if (latest.current.locked || gesture.current || deleteRef.current || modeRef.current !== "annotation" || toolRef.current !== "select") return;
    if (editorRef.current?.annotation.id === id || !commitText()) return;
    const annotation = latest.current.annotations.find((item) => item.id === id);
    if (annotation?.kind === "text") openEditor(annotation, false);
  }
  function updateText(value: string) {
    const draft = editorRef.current;
    if (!draft) return;
    editorRef.current = { ...draft, annotation: { ...draft.annotation, text: value } };
    setEditor(editorRef.current); setError("");
  }
  function setComposing(value: boolean) { composing.current = value; }
  function commitText(): boolean {
    const draft = editorRef.current;
    if (!draft) return true;
    if (composing.current || latest.current.locked) return false;
    if (draft.isNew && latest.current.annotations.length >= creationLimit()) {
      closeEditor(); chooseTool("select");
      setError(`This layout has reached its limit of ${creationLimit()} annotations.`);
      return true;
    }
    try {
      annotationSnapshot([draft.annotation]);
    } catch {
      setError("Enter non-empty text up to 2,000 characters. Press Escape to cancel editing.");
      return false;
    }
    const accepted = { ...draft.annotation };
    latest.current.setAnnotations((annotations) => draft.isNew
      ? annotationSnapshot([...annotations, accepted])
      : annotationSnapshot(annotations.map((annotation) => annotation.id === accepted.id ? accepted : annotation)));
    closeEditor(); select(accepted.id); setError("");
    return true;
  }
  function cycleHit(targetId: string | undefined, hitIds: readonly string[]) {
    // DOM hit order follows the rendered layers. Selection never reorders annotations.
    const ids = [...new Set(hitIds)].filter(id => latest.current.annotations.some(item => item.id === id));
    if (!ids.length) return targetId;
    const index = Math.max(0, ids.indexOf(selectedRef.current ?? ""));
    return ids[(index + 1) % ids.length];
  }
  function selectAt(targetId?: string, hitIds?: readonly string[]) {
    if (latest.current.locked || gesture.current || editorRef.current || deleteRef.current ||
        modeRef.current !== "annotation" || toolRef.current !== "select") return;
    select((hitIds ? cycleHit(targetId, hitIds) : targetId) ?? null);
  }
  function begin(event: AnnotationPointer, targetId?: string, handle?: ResizeHandle, hitIds?: readonly string[], origins?: Origins): boolean {
    const current = latest.current;
    if (modeRef.current !== "annotation" || current.locked || deleteRef.current || gesture.current ||
        event.button !== 0 || event.isPrimary === false) return false;
    if (editorRef.current && !commitText()) { event.preventDefault(); event.stopPropagation(); return true; }
    const start = current.toGraph({ x: event.clientX, y: event.clientY });
    if (toolRef.current === "text") {
      event.preventDefault(); event.stopPropagation();
      if (current.annotations.length >= creationLimit()) {
        setError(`A layout can contain at most ${creationLimit()} annotations.`); chooseTool("select"); return true;
      }
      openEditor({ id: crypto.randomUUID(), kind: "text", x: start.x, y: start.y, text: "", color: "gray", size: "medium" }, true);
      return true;
    }
    let original: Annotation;
    let kind: RectangleGesture["kind"];
    if (toolRef.current === "rectangle" || toolRef.current === "ellipse") {
      if (current.annotations.length >= creationLimit()) {
        setError(`A layout can contain at most ${creationLimit()} annotations.`); chooseTool("select");
        event.preventDefault(); event.stopPropagation(); return true;
      }
      original = { id: crypto.randomUUID(), kind: toolRef.current, x: start.x, y: start.y,
        width: 0, height: 0, color: "blue", fill: "light", border: "normal" };
      kind = "draw";
      select(null);
    } else {
      if (event.altKey && hitIds?.length) {
        targetId = cycleHit(targetId, hitIds);
        handle = undefined;
      }
      const target = current.annotations.find((annotation) => annotation.id === targetId);
      if (!target) { select(null); return false; }
      original = { ...target };
      kind = target.kind !== "text" && handle ? "resize" : "move";
      select(target.id);
    }
    event.preventDefault(); event.stopPropagation();
    gesture.current = original.kind === "text"
      ? { kind: "move-text", original, start, pointerId: event.pointerId, capture: event.currentTarget }
      : { kind, original, start, handle, pointerId: event.pointerId, capture: event.currentTarget };
    if (origins && kind === "move" && original.kind !== "text" && armed === original.id) {
      gesture.current.origins = origins;
      setMoving(origins);
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    current.onBusy(true);
    setPreview(kind === "draw" ? null : original);
    setError("");
    return true;
  }
  function move(event: AnnotationPointer): boolean {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return false;
    event.preventDefault(); event.stopPropagation();
    const point = latest.current.toGraph({ x: event.clientX, y: event.clientY });
    setPreview(active.kind === "move-text" ? textMovePreview(active.original, active.start, point) : rectanglePreview(active, point));
    return true;
  }
  function end(event: AnnotationPointer): boolean {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return false;
    event.preventDefault(); event.stopPropagation();
    const point = latest.current.toGraph({ x: event.clientX, y: event.clientY });
    const accepted = active.kind === "move-text" ? textMovePreview(active.original, active.start, point) : finishRectangle(active, point);
    release(); chooseTool("select");
    if (active.kind === "draw" && latest.current.annotations.length >= creationLimit()) {
      setError(`This layout has reached its limit of ${creationLimit()} annotations.`);
      return true;
    }
    if (accepted && !latest.current.locked) {
      if (active.origins) {
        const dx = accepted.x-active.original.x, dy = accepted.y-active.original.y;
        if (!latest.current.moveItems || (!dx && !dy)) return true;
        latest.current.moveItems(active.origins, dx, dy);
      }
      latest.current.setAnnotations((annotations) => active.kind === "draw"
        ? annotationSnapshot([...annotations, accepted])
        : annotationSnapshot(annotations.map((annotation) => annotation.id === accepted.id ? accepted : annotation)));
      select(accepted.id);
    }
    return true;
  }
  function cancelPointer(event: Pick<AnnotationPointer, "pointerId">) {
    if (gesture.current?.pointerId === event.pointerId) cancel();
  }
  function updateShape(patch: Partial<Pick<ShapeAnnotation, "color" | "fill" | "border" | "name" | "description" | "x" | "y">>) {
    if (latest.current.locked || gesture.current || editorRef.current || deleteRef.current || modeRef.current !== "annotation") return;
    arm(null);
    latest.current.setAnnotations((annotations) => annotationSnapshot(annotations.map((annotation) =>
      annotation.id === selectedRef.current && annotation.kind !== "text" ? { ...annotation, ...patch } : annotation)));
  }
  function selectShape(id: string) {
    if (latest.current.locked || gesture.current || editorRef.current || deleteRef.current ||
        modeRef.current !== "annotation" || toolRef.current !== "select") return;
    if (!id || latest.current.annotations.some(annotation => annotation.id === id && annotation.kind !== "text")) {
      select(id || null);
    }
  }
  function applyKeyboardMove(active: NonNullable<typeof keyboardMove.current>) {
    const { original, origins, dx, dy, group } = active;
    const current = latest.current;
    if (!current.moveItems || current.locked) return;
    current.moveItems(origins, dx, dy, group);
    current.setAnnotations(items => annotationSnapshot(items.map(item => item.id === original.id
      ? { ...item, x: original.x + dx, y: original.y + dy } : item)));
  }
  function escape() {
    const active = keyboardMove.current;
    if (active) applyKeyboardMove({ ...active, dx: 0, dy: 0 });
    cancel();
  }
  function moveSelectedShape(dx: number, dy: number, origins?: Origins): boolean {
    if (latest.current.locked || gesture.current || editorRef.current || deleteRef.current ||
        modeRef.current !== "annotation" || toolRef.current !== "select") return false;
    const shape = latest.current.annotations.find(annotation => annotation.id === selectedRef.current);
    if (!shape || shape.kind === "text") return false;
    if (armed === shape.id) {
      if (!origins?.size || !latest.current.moveItems) return false;
      // Freeze membership and work from the initial coordinates until Enter or Esc.
      const active = keyboardMove.current ?? { group: Symbol(), original: shape, origins, dx: 0, dy: 0 };
      if (!keyboardMove.current) {
        keyboardMove.current = active;
        setMoving(origins);
      }
      active.dx += dx;
      active.dy += dy;
      applyKeyboardMove(active);
      return true;
    }
    const x = shape.x + dx, y = shape.y + dy;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    updateShape({ x, y });
    return true;
  }
  function setTextStyle(patch: Partial<Pick<TextAnnotation, "color" | "size">>) {
    if (latest.current.locked || gesture.current || editorRef.current || deleteRef.current || modeRef.current !== "annotation") return;
    arm(null);
    latest.current.setAnnotations((annotations) => annotationSnapshot(annotations.map((annotation) =>
      annotation.id === selectedRef.current && annotation.kind === "text" ? { ...annotation, ...patch } : annotation)));
  }
  function requestDelete() {
    if (latest.current.locked || gesture.current || editorRef.current || deleteRef.current || modeRef.current !== "annotation") return;
    const annotation = latest.current.annotations.find((item) => item.id === selectedRef.current);
    if (!annotation) return;
    arm(null); deleteRef.current = annotation.id; setDeleteId(annotation.id);
  }
  function cancelDelete() { deleteRef.current = null; setDeleteId(null); }
  function confirmDelete() {
    if (latest.current.locked || !deleteRef.current) return;
    const id = deleteRef.current;
    cancelDelete();
    latest.current.setAnnotations((annotations) => annotations.filter((annotation) => annotation.id !== id));
    select(null);
  }
  return { armed: selected && armed === selected.id, arm, moving, mode, tool, selected, selectedId, preview, deleteTarget, error, editor,
    editText, updateText, commitText, setComposing, setTextStyle,
    clipboardCommand, switchMode, setActiveTool, begin, move, end, cancelPointer, cancel, reset,
    updateShape, selectShape, selectAt, moveSelectedShape, escape, requestDelete, cancelDelete, confirmDelete,
    get gestureActive() { return gesture.current !== null; },
  };
}
export type AnnotationWorkspace = ReturnType<typeof useAnnotationWorkspace>;
