import { DASHBOARD_REPO } from "../config";
import type { GreenlightMode } from "./greenlight";

export const appName = (name: string) =>
  name === DASHBOARD_REPO ? "Patchboard" : name;

export async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

export const post = <T = unknown>(url: string, body: unknown) =>
  call<T>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const startTask = (
  note: { repo: string; number: number },
  mode: GreenlightMode,
) => post(`/api/notes/${note.repo}/${note.number}`, { action: mode });
