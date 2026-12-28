import "server-only";

import { get, put } from "@vercel/blob";

/**
 * Durable dashboard snapshot in a private Vercel Blob. Unlike the Data Cache
 * it is not evicted and survives deploys, so a visit never has to wait on the
 * full GitHub fan-out. Optional: without BLOB_READ_WRITE_TOKEN every call is a
 * no-op and the Data Cache path is used alone.
 */

const SNAPSHOT_PATH = "dashboard/snapshot-v1.json";

export function snapshotStoreEnabled(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export async function readSnapshot<T>(): Promise<T | null> {
  if (!snapshotStoreEnabled()) return null;
  try {
    // useCache:false — the CDN copy can lag right after a write.
    const result = await get(SNAPSHOT_PATH, {
      access: "private",
      useCache: false,
    });
    if (!result || result.statusCode !== 200) return null;
    return (await new Response(result.stream).json()) as T;
  } catch (error) {
    console.warn(
      "[bug-review] snapshot read failed:",
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}

export async function writeSnapshot(payload: unknown): Promise<void> {
  if (!snapshotStoreEnabled()) return;
  try {
    await put(SNAPSHOT_PATH, JSON.stringify(payload), {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
      allowOverwrite: true,
    });
  } catch (error) {
    console.warn(
      "[bug-review] snapshot write failed:",
      error instanceof Error ? error.message : error,
    );
  }
}
