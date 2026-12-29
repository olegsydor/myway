import { useEffect, useRef, type ReactNode } from "react";
export function AccountDialog({ children, onClose, busy, labelledBy }: { children: ReactNode; onClose: () => void; busy: boolean; labelledBy?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const invoker = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    dialog?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')?.focus();
    return () => {
      dialog?.close();
      if (invoker?.isConnected) invoker.focus();
      else document.querySelector<HTMLButtonElement>(".profile")?.focus();
    };
  }, []);
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);
  return <dialog ref={ref} className="auth-card account-dialog" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : "Account"}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>{children}</dialog>;
}
