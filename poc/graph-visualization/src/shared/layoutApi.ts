import { ApiError, request as authenticatedFetch } from "../auth/http.ts";
import { annotationSnapshot, type Annotation } from "./annotations.ts";
import type { LayoutDetail, LayoutPosition, SavedLayout } from "./persistentLayouts";

async function request<T>(path: string, method = "GET", body?: unknown, signal?: AbortSignal, version?: string): Promise<T> {
  if (["PATCH","PUT","DELETE"].includes(method) && !version?.trim()) {
    throw new ApiError(428, "Missing layout version. Reload the saved layout before writing.")
  }
  const response = await authenticatedFetch(`/api/layouts${path}`, {
    method, signal,
    headers: { ...(version ? { "X-Layout-Version":version } : {}), Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const detail = typeof error?.detail === "string" ? error.detail :
      Array.isArray(error?.detail) ? error.detail.map((item: { msg?: string }) => item.msg ?? "Invalid layout").join("; ") :
      `Layout request failed (${response.status})`;
    throw new Error(detail);
  }
  if (response.status === 204) return undefined as T;
  return await response.json() as T;
}

export function fetchLayouts(signal?: AbortSignal): Promise<SavedLayout[]> {
  return request("", "GET", undefined, signal);
}

function acceptedDetail(detail: LayoutDetail): LayoutDetail {
  if (!Object.hasOwn(detail, "annotations")) {
    throw new Error("Layout data is incomplete. Reload the application after its server update.");
  }
  return { ...detail, annotations: annotationSnapshot(detail.annotations) };
}

export async function fetchLayout(id: number, signal?: AbortSignal): Promise<LayoutDetail> {
  return acceptedDetail(await request<LayoutDetail>(`/${id}`, "GET", undefined, signal));
}

export async function createLayout(name: string, positions: LayoutPosition[], annotations: readonly Annotation[] = []): Promise<LayoutDetail> {
  return acceptedDetail(await request<LayoutDetail>("", "POST", { name, positions, annotations: annotationSnapshot(annotations) }));
}

export async function createInitialLayout(positions: LayoutPosition[], annotations: readonly Annotation[]): Promise<LayoutDetail> {
  return acceptedDetail(await request<LayoutDetail>("", "POST", {
    name: "Main", positions, annotations: annotationSnapshot(annotations), is_initial: true,
  }));
}

export async function saveLayout(id: number, positions: LayoutPosition[], annotations: readonly Annotation[], version: string): Promise<LayoutDetail> {
  return acceptedDetail(await request<LayoutDetail>(`/${id}/workspace`, "PUT", { positions, annotations: annotationSnapshot(annotations) }, undefined, version));
}

export function updateLayout(id: number, data: { name?: string; is_default?: true }, version: string): Promise<SavedLayout> {
  return request(`/${id}`, "PATCH", data, undefined, version);
}

export async function deleteLayout(id: number, version: string): Promise<void> {
  await request(`/${id}`, "DELETE", undefined, undefined, version);
}
