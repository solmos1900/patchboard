/**
 * Client helpers for the dashboard Refresh path (button + pull-to-refresh).
 * Posts to /api/refresh so the tagged dashboard cache is cleared and data refetched.
 */

import type {
  BugIssue,
  DashboardSummary,
  ReviewPullRequest,
} from "@/lib/types";

export type RefreshPayload = {
  issues: BugIssue[];
  open: ReviewPullRequest[];
  recent: ReviewPullRequest[];
  summary?: DashboardSummary;
  refreshedAt?: string;
};

export type RefreshResult =
  | { ok: true; data: RefreshPayload }
  | { ok: false; error: string };

export type FetchLike = (
  input: string,
  init?: { method?: string },
) => Promise<{
  ok: boolean;
  json(): Promise<unknown>;
}>;

/**
 * Call the same Refresh endpoint the header button uses.
 * Returns structured success/error so UI can show a spinner then confirmation.
 */
export async function fetchDashboardRefresh(
  fetchFn: FetchLike = fetch,
): Promise<RefreshResult> {
  try {
    const res = await fetchFn("/api/refresh", { method: "POST" });
    const data = (await res.json()) as RefreshPayload & { error?: string };
    if (!res.ok) {
      return { ok: false, error: data.error || "Failed to refresh" };
    }
    return {
      ok: true,
      data: {
        issues: data.issues ?? [],
        open: data.open ?? [],
        recent: data.recent ?? [],
        summary: data.summary,
        refreshedAt: data.refreshedAt,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Refresh failed",
    };
  }
}

/** Pull distance (px) before release triggers a refresh. */
export const PULL_REFRESH_THRESHOLD = 72;

/**
 * Map finger travel to indicator pull distance with resistance past the threshold.
 * Keeps the gesture feeling natural without fighting native overscroll.
 */
export function pullDistanceFromDelta(deltaY: number): number {
  if (deltaY <= 0) return 0;
  if (deltaY <= PULL_REFRESH_THRESHOLD) return deltaY;
  const over = deltaY - PULL_REFRESH_THRESHOLD;
  return PULL_REFRESH_THRESHOLD + over * 0.35;
}

export function shouldTriggerPullRefresh(
  pullDistance: number,
  threshold: number = PULL_REFRESH_THRESHOLD,
): boolean {
  return pullDistance >= threshold;
}
