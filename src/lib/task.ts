import "server-only";

import { buildGreenlightRequest, type TaskMode } from "./greenlight";
import { toSessionUrl } from "./note-status";

/** Shown to you as-is, so keep messages plain. */
export class UserError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

function taskUrl(): string {
  const url = process.env.PATCHBOARD_WEBHOOK_URL?.trim();
  if (!url) {
    throw new UserError(
      "Set PATCHBOARD_WEBHOOK_URL to enable Plan and Build.",
      503,
    );
  }
  return url;
}

/** Fail before changing anything on GitHub when no task is configured. */
export const requireTask = () => void taskUrl();

export async function fireTask(
  mode: TaskMode,
  repo: string,
  number: number,
): Promise<string | null> {
  const url = taskUrl();
  const res = await fetch(url, {
    method: "POST",
    ...buildGreenlightRequest({
      url,
      key: process.env.PATCHBOARD_WEBHOOK_KEY?.trim(),
      mode,
      repo,
      number,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new UserError(`The task trigger returned ${res.status}.`, 502);
  }
  const reply = await res.json().catch(() => null);
  return toSessionUrl(reply?.claude_code_session_url);
}

export function errorResponse(error: unknown): Response {
  if (error instanceof UserError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  const raw = error instanceof Error ? error.message : "Request failed";
  console.warn("[patchboard]", raw);
  const status = Number(raw.match(/^GitHub API (\d+)/)?.[1]);
  const message =
    status === 403
      ? "GitHub refused. The token needs Contents, Issues and Pull requests set to read and write."
      : status === 405
        ? "GitHub can't merge this yet. It may have conflicts or unfinished checks."
        : status === 409
          ? "This pull request changed since you opened it. Reload and look again."
          : status === 404
            ? "Not found on GitHub."
            : status
              ? `GitHub returned an error (${status}).`
              : raw;
  return Response.json({ error: message }, { status: status || 500 });
}
