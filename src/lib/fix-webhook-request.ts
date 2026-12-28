import { OWNER_NAME } from "../config";

/**
 * Build the fix-bot notify request (pure — no server-only imports, so it is
 * unit-testable).
 *
 * Two target shapes:
 * - A Claude Code scheduled task's API trigger
 *   (`https://api.anthropic.com/v1/claude_code/routines/<id>/fire`): needs the
 *   beta + version headers and takes run context as freeform `text`.
 * - Any other webhook: the original `{"repo","issue"}` JSON body.
 */

export const ROUTINE_FIRE_BETA = "experimental-cc-routine-2026-04-01";
export const ANTHROPIC_VERSION = "2023-06-01";

const ROUTINE_FIRE_PATH = /^\/v1\/claude_code\/routines\/[^/]+\/fire\/?$/;

export function isRoutineFireUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.hostname === "api.anthropic.com" &&
      ROUTINE_FIRE_PATH.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

export function buildFixWebhookRequest(input: {
  url: string;
  key?: string;
  headerName?: string;
  repo: string;
  issue: number;
}): { headers: Record<string, string>; body: string } {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (isRoutineFireUrl(input.url)) {
    // The trigger's token always goes in Authorization: Bearer.
    if (input.key) headers.Authorization = `Bearer ${input.key}`;
    headers["anthropic-beta"] = ROUTINE_FIRE_BETA;
    headers["anthropic-version"] = ANTHROPIC_VERSION;
    // The task receives this wrapped as untrusted data; its saved prompt
    // opts in to reading the repo and issue number from it.
    const text =
      `${OWNER_NAME} approved a bug for fixing in the bug-review dashboard.\n` +
      `repo: ${input.repo}\n` +
      `issue: ${input.issue}\n` +
      `url: https://github.com/${input.repo}/issues/${input.issue}`;
    return { headers, body: JSON.stringify({ text }) };
  }

  const headerName = input.headerName || "Authorization";
  if (input.key) {
    headers[headerName] =
      headerName.toLowerCase() === "authorization"
        ? `Bearer ${input.key}`
        : input.key;
  }
  return {
    headers,
    body: JSON.stringify({ repo: input.repo, issue: input.issue }),
  };
}
