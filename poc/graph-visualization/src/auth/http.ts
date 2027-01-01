import {demoRoute, inDemo} from "../demo/mode.ts"
export class ApiError extends Error {
  status: number;
  code: string;
  readonly detail?: unknown;
  constructor(status: number, code: string, detail?: unknown) {
    super(code);
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}
export class StaleRequest extends Error { constructor() { super("Account changed; request cancelled"); } }
let generation = 0;
let workspaceRevision = 0;
let writesPaused = false;
let changed: (() => void) | null = null;
export function onWorkspaceChanged(handler: typeof changed) { changed = handler; }
export function pauseWorkspaceWrites(value: boolean) { writesPaused = value; }
let csrf: string | null = null;
let account: number | null = null;
let onInvalid: ((error: ApiError) => void) | null = null;
let interrupted = false;
let onNetwork: ((lost: boolean) => void) | null = null;
export function onNetworkChange(handler: typeof onNetwork) { onNetwork = handler; }
export function networkState(lost: boolean) {
  interrupted = lost;
  onNetwork?.(lost);
}
const pending = new Set<AbortController>();
export function identityGeneration() { return generation; }
export function currentAccount() { return account; }
export function invalidateWorkspace() { setIdentity(account, csrf, workspaceRevision); }
export function setIdentity(id: number | null, token: string | null, revision = 0) {
  generation++;
  workspaceRevision = revision;
  writesPaused = false;
  for (const controller of pending) controller.abort();
  pending.clear();
  interrupted = false;
  account = id; csrf = token;
}
export function setCsrf(token: string) { csrf = token; }
export function onAuthInvalid(handler: ((error: ApiError) => void) | null) { onInvalid = handler; }
export async function request(path: string, init: RequestInit = {}, authFlow = false): Promise<Response> {
  if (demoRoute) {
    if (!__GUEST_DEMO__ || !inDemo) throw Error("Demo unavailable")
    const {demoRequest} = await import("../demo/session.ts")
    return demoRequest(path, init)
  }
  const started = generation;
  if (interrupted && account !== null && !["GET", "HEAD"].includes(init.method ?? "GET")) {
    const session = await authRequest<{ user: { id: number }; csrf_token: string }>("/me");
    if (generation !== started) throw new StaleRequest();
    if (session.user.id !== account || session.csrf_token !== csrf) {
      onInvalid?.(new ApiError(403, "csrf_failed"));
      throw new StaleRequest();
    }
    networkState(false);
  }
  if (writesPaused && !["GET", "HEAD"].includes(init.method ?? "GET")) throw new StaleRequest();
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (init.signal?.aborted) controller.abort();
  init.signal?.addEventListener("abort", abort, { once: true });
  pending.add(controller);
  const headers = new Headers(init.headers);
  if (!["GET", "HEAD"].includes(init.method ?? "GET")) {
    headers.set("Content-Type", "application/json");

  }
  if (account !== null && !authFlow) headers.set("X-Workspace-Revision", String(workspaceRevision));
  if (csrf) headers.set("X-CSRF-Token", csrf);
  try {
    const response = await fetch(path, { ...init, headers, credentials: "same-origin", signal: controller.signal, cache: "no-store" });
    if (generation !== started) throw new StaleRequest();
    if (!response.ok) {
      const body = await response.clone().json().catch(() => null);
      const detail = typeof body?.detail === "string" ? body.detail : Array.isArray(body?.detail)
        ? body.detail.map((item: { msg?: string }) => item.msg ?? "Invalid input").join("; ") : `Request failed (${response.status})`;
      const code = typeof body?.detail?.code === "string" ? body.detail.code : detail;
      if (generation !== started) throw new StaleRequest();
      const error = new ApiError(response.status, code, body?.detail);
      if ((!authFlow || account !== null) && (response.status === 401 || (response.status === 403 && ["account_blocked", "account_pending_deletion", "email_verification_required", "csrf_failed"].includes(code)))) {
        onInvalid?.(error);
      }
      if (response.status === 409 && code === "workspace_changed") changed?.();
      throw error;
    }
    // Consume before releasing generation guard, including a slow response body.
    const buffer = await response.arrayBuffer();
    if (generation !== started) throw new StaleRequest();
    return new Response(response.status === 204 ? null : buffer, { status: response.status, statusText: response.statusText, headers: response.headers });
  } catch (error) {
    if (generation !== started) throw new StaleRequest();
    if (account !== null && !controller.signal.aborted && (!(error instanceof ApiError) || error.status >= 500))
      networkState(true);
    throw error;
  } finally {
    pending.delete(controller);
    init.signal?.removeEventListener("abort", abort);
  }
}
export async function authRequest<T>(path: string, body?: unknown): Promise<T> {
  const started = generation;
  const response = await request(`/api/auth${path}`, body === undefined ? {} : { method: "POST", body: JSON.stringify(body) }, true);
  const result = response.status === 204 ? undefined : await response.json();
  if (generation !== started) throw new StaleRequest();
  return result as T;
}
