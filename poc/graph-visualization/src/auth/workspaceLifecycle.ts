export interface WorkspaceExit {
  dirty: boolean;
  leaveEditor?: (proceed: () => void, keep: () => void) => void;
  busy: boolean;
  save: () => Promise<boolean>;
  stopRecovery: () => void;
  preserve: () => Promise<void>;
}
let current: WorkspaceExit | null = null;
export function registerWorkspace(value: WorkspaceExit) {
  current = value;
  return () => { if (current === value) current = null; };
}
export function workspaceExit() { return current; }
