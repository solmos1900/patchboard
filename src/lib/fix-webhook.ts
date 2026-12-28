import "server-only";

import { buildFixWebhookRequest } from "./fix-webhook-request";

export type FixNotifyStatus = "skipped" | "ok" | "failed";

/**
 * Notify the fix bot after a successful approval.
 * Runs only on the server; secrets never reach the client.
 * Failures are swallowed so approval is never rolled back.
 * `FIX_WEBHOOK_URL` may be a Claude Code scheduled task's API trigger
 * (see {@link buildFixWebhookRequest}).
 */
export async function notifyFixBot(input: {
  repo: string;
  issue: number;
}): Promise<FixNotifyStatus> {
  const url = process.env.FIX_WEBHOOK_URL?.trim();
  if (!url) return "skipped";

  const { headers, body } = buildFixWebhookRequest({
    url,
    key: process.env.FIX_WEBHOOK_KEY?.trim(),
    headerName: process.env.FIX_WEBHOOK_KEY_HEADER?.trim(),
    repo: input.repo,
    issue: input.issue,
  });

  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body,
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      // Status only — never log the key or response body.
      console.warn(`[bug-review] fix webhook returned ${res.status}`);
      return "failed";
    }
    return "ok";
  } catch {
    return "failed";
  }
}
