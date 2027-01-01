import { useEffect, useLayoutEffect, useRef } from "react";
import { dispatchShortcut, isEditableTarget, registerGraphKeyboard, resolveShortcut, type ShortcutContext } from "./graphShortcuts.ts";

export function useGraphShortcuts(context: Omit<ShortcutContext, "canvas" | "createSurface" | "editable" | "modal"> & {
  fallback: (event: KeyboardEvent) => void;
}) {
  const latest = useRef(context);
  useLayoutEffect(() => { latest.current = context; });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      // Capture runs before menu React handlers, including for Cmd/Ctrl+S.
      const panelLauncher = Boolean(target?.closest("[data-panel-launcher]"));
      if ((target?.closest('[role="menubar"], [role="menu"]') && !panelLauncher) ||
          document.querySelector('[role="menubar"] [role="menu"]')) return;
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.code === "KeyK" &&
          latest.current.workspaceMode !== "annotation" && !latest.current.form && !isEditableTarget(target) &&
          !event.isComposing && !event.repeat && !document.querySelector('dialog[open], [aria-modal="true"]')) {
        event.preventDefault();
        document.querySelector<HTMLButtonElement>("[data-panel-launcher]")?.click();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.code === "KeyZ" &&
          !isEditableTarget(target) && !event.isComposing && !document.querySelector('dialog[open], [aria-modal="true"]')) {
        event.preventDefault();
        if (!event.repeat) document.querySelector<HTMLButtonElement>(
          event.shiftKey ? '.history [aria-label="Redo"]' : '.history [aria-label="Undo"]')?.click();
        return;
      }
      if (panelLauncher && !["createNode", "createEdge", "saveLayout"].includes(resolveShortcut(event) ?? "")) return;
      const modal = Boolean(document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]'));
      const canvas = Boolean(target?.closest(".react-flow-container")) ||
        Boolean(target?.closest(".inspector:not(.graph-editor)") &&
          (event.key === "F2" || (target.matches(".inspector") && (event.key === "Delete" || event.key === "Backspace"))));
      const editable = isEditableTarget(event.target);
      const createSurface = panelLauncher || target === document.body;
      if (!dispatchShortcut(event, { ...latest.current, canvas, createSurface, editable, modal }) &&
          latest.current.workspaceMode !== "annotation" && canvas && !editable && !modal && !latest.current.busy &&
          !event.repeat && !event.isComposing) latest.current.fallback(event);
    };
    return registerGraphKeyboard(window, listener);
  }, []);
}
