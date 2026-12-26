export const GRAPH_SHORTCUTS = {
  cancelAnnotation: "escape", saveLayout: "mod+s", createNode: "n", createEdge: "e", editElement: "f2", deleteElement: ["delete", "backspace"],
} as const;
export type ShortcutAction = keyof typeof GRAPH_SHORTCUTS;
export type Key = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey"> & { code?: string };
export function resolveShortcut(event: Key, bindings: Record<ShortcutAction, string | readonly string[]> = GRAPH_SHORTCUTS): ShortcutAction | null {
  const typedKey = event.key.toLowerCase();
  const physicalCreateKey = /^\p{Letter}$/u.test(typedKey) && !/^[a-z]$/.test(typedKey);
  const key = physicalCreateKey && event.code === "KeyN" ? "n"
    : physicalCreateKey && event.code === "KeyE" ? "e" : typedKey;
  if (event.altKey || (event.shiftKey && key !== "n" && key !== "e")) return null;
  for (const action of Object.keys(bindings) as ShortcutAction[]) {
    const configured = bindings[action];
    for (const binding of typeof configured === "string" ? [configured] : configured) {
      if (binding.startsWith("mod+")) {
        if (event.ctrlKey !== event.metaKey && key === binding.slice(4)) return action;
      } else if (!event.ctrlKey && !event.metaKey && key === binding) return action;
    }
  }
  return null;
}
export function isEditableTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest(
    'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"]',
  ));
}
export interface ShortcutContext {
  canvas: boolean; createSurface?: boolean; editable: boolean; modal: boolean; busy: boolean; form: boolean;
  workspaceMode?: "graph" | "annotation";
  annotationGesture?: boolean;
  annotationEditing?: boolean;
  run: (action: ShortcutAction) => void; notice: () => void;
}
export function dispatchShortcut(event: KeyboardEvent, context: ShortcutContext): boolean {
  const action = resolveShortcut(event);
  if (!action) return false;
  if (action === "saveLayout") {
    event.preventDefault();
    if (event.repeat || event.isComposing) return true;
    if (context.modal || context.annotationEditing) context.notice();
    else if (!context.busy) context.run(action);
    return true;
  }
  if (action === "cancelAnnotation" && context.workspaceMode !== "annotation") return false;
  const create = action === "createNode" || action === "createEdge";
  if (context.workspaceMode === "annotation" && (create || action === "editElement")) return false;
  const inScope = context.canvas || (create && context.createSurface);
  const cancellingEditor = action === "cancelAnnotation" && context.workspaceMode === "annotation" && context.annotationEditing;
  const cancellingGesture = action === "cancelAnnotation" && context.annotationGesture;
  if (event.defaultPrevented || event.repeat || event.isComposing || !inScope ||
      (context.editable && !cancellingEditor) || context.modal || (context.busy && !cancellingGesture && !cancellingEditor) || (context.form && !create)) return false;
  event.preventDefault();
  context.run(action);
  return true;
}

export function registerGraphKeyboard(target: Pick<Window, "addEventListener" | "removeEventListener">, listener: (event: KeyboardEvent) => void) {
  target.addEventListener("keydown", listener, true);
  return () => target.removeEventListener("keydown", listener, true);
}
