import "server-only";

import { get, put } from "@vercel/blob";

/** Small private JSON documents in Vercel Blob (passkeys, push devices). */
export function blobEnabled(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

/** Missing reads as the fallback; other failures throw so nothing is lost. */
export async function readJson<T>(path: string, fallback: T): Promise<T> {
  const result = await get(path, { access: "private", useCache: false });
  if (!result || result.statusCode !== 200) return fallback;
  return (await new Response(result.stream).json()) as T;
}

export async function writeJson(path: string, value: unknown): Promise<void> {
  await put(path, JSON.stringify(value), {
    access: "private",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
  });
}
