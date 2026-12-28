import "server-only";

export type ReviseNotifyStatus = "skipped" | "ok" | "failed";

/**
 * Notify the revise assistant after an owner comment marks needs-follow-up.
 * Runs only on the server; secrets never reach the client.
 * Failures are swallowed so commenting is never rolled back.
 */
export async function notifyReviseBot(input: {
  repo: string;
  issue: number;
  commentId: number;
  commentUrl: string;
  comment: string;
}): Promise<ReviseNotifyStatus> {
  const url = process.env.REVISE_WEBHOOK_URL?.trim();
  if (!url) return "skipped";

  const key = process.env.REVISE_WEBHOOK_KEY?.trim();
  const headerName =
    process.env.REVISE_WEBHOOK_KEY_HEADER?.trim() || "Authorization";

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (key) {
    headers[headerName] =
      headerName.toLowerCase() === "authorization" ? `Bearer ${key}` : key;
  }

  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        repo: input.repo,
        issue: input.issue,
        commentId: input.commentId,
        commentUrl: input.commentUrl,
        comment: input.comment,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return "failed";
    return "ok";
  } catch {
    return "failed";
  }
}
