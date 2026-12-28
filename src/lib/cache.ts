import "server-only";

import { after } from "next/server";
import { revalidateTag, unstable_cache } from "next/cache";
import { fetchAllBugIssues } from "./github";
import { fetchAllPullRequests } from "./github-prs";
import { isMockDataEnabled } from "./issues";
import { getMockIssues, getMockPullRequests } from "./mock-data";
import {
  computeDashboardSummary,
  mergePrLinksIntoIssues,
  sortPullRequests,
} from "./pr-utils";
import { sortIssues } from "./issue-utils";
import type { BugIssue, DashboardSummary, ReviewPullRequest } from "./types";
import {
  DASHBOARD_CACHE_SECONDS,
  DASHBOARD_SOFT_STALE_SECONDS,
  DASHBOARD_WARM_MIN_AGE_SECONDS,
  serverTimingHeader,
  snapshotAgeMs,
} from "./cache-policy";
import { readSnapshot, snapshotStoreEnabled, writeSnapshot } from "./snapshot-store";

export {
  DASHBOARD_CACHE_SECONDS,
  DASHBOARD_SOFT_STALE_SECONDS,
  DASHBOARD_WARM_MIN_AGE_SECONDS,
  serverTimingHeader,
  snapshotAgeMs,
};

/** Shared cache tag — soft-revalidate after mutations; hard-expire on Refresh. */
export const DASHBOARD_CACHE_TAG = "dashboard-data";

export type DashboardPayload = {
  issues: BugIssue[];
  openPrs: ReviewPullRequest[];
  recentPrs: ReviewPullRequest[];
  summary: DashboardSummary;
  mock: boolean;
  /** When this snapshot was fetched from GitHub (or mock). */
  refreshedAt: string;
};

/** Set when loadDashboardUncached actually runs (vs a pure cache hit). */
let lastLoadWasFresh = false;

async function loadDashboardUncached(): Promise<DashboardPayload> {
  lastLoadWasFresh = true;
  const started = Date.now();
  const refreshedAt = new Date().toISOString();
  const mock = isMockDataEnabled();

  if (mock) {
    const raw = sortIssues(getMockIssues());
    const pulls = getMockPullRequests(raw);
    const openPrs = sortPullRequests(pulls.open, "severity");
    const recentPrs = sortPullRequests(pulls.recent, "updated");
    const issues = mergePrLinksIntoIssues(raw, openPrs);
    const totalMs = Date.now() - started;
    console.info(
      `[bug-review] dashboard fetch total=${totalMs}ms mock=true source=fresh`,
    );
    return {
      issues,
      openPrs,
      recentPrs,
      summary: computeDashboardSummary(issues, openPrs, recentPrs, refreshedAt),
      mock: true,
      refreshedAt,
    };
  }

  // Overlap bug listing with PR GraphQL instead of waiting for issues first.
  const issuesStarted = Date.now();
  const issuesPromise = fetchAllBugIssues().then((list) => {
    console.info(
      `[bug-review] issues fetch total=${Date.now() - issuesStarted}ms`,
    );
    return sortIssues(list);
  });
  const pullsPromise = fetchAllPullRequests(issuesPromise);
  const [raw, pulls] = await Promise.all([issuesPromise, pullsPromise]);
  const openPrs = sortPullRequests(pulls.open, "severity");
  const recentPrs = sortPullRequests(pulls.recent, "updated");
  const issues = mergePrLinksIntoIssues(raw, openPrs);

  const totalMs = Date.now() - started;
  console.info(
    `[bug-review] dashboard fetch total=${totalMs}ms mock=false source=fresh`,
  );

  const payload: DashboardPayload = {
    issues,
    openPrs,
    recentPrs,
    summary: computeDashboardSummary(issues, openPrs, recentPrs, refreshedAt),
    mock: false,
    refreshedAt,
  };
  // Every live GitHub load also updates the durable snapshot.
  await writeSnapshot(payload);
  return payload;
}

/**
 * Cached dashboard snapshot (~24h Data Cache SWR). Mutations soft-revalidate;
 * Refresh / pull-to-refresh hard-expire via {@link invalidateDashboardCache}.
 */
export const loadDashboardCached = unstable_cache(
  loadDashboardUncached,
  ["dashboard-payload-v2"],
  {
    revalidate: DASHBOARD_CACHE_SECONDS,
    tags: [DASHBOARD_CACHE_TAG],
  },
);

/** Hard expire — next read must hit GitHub. Used by Refresh / pull-to-refresh. */
export function invalidateDashboardCache(): void {
  revalidateTag(DASHBOARD_CACHE_TAG, { expire: 0 });
}

/**
 * Soft revalidate — keep serving the last snapshot while a background refresh
 * runs. Used after Approve / Comment so the optimistic UI stays snappy. With
 * the Blob snapshot store, also rebuild it after the response so the next
 * visit doesn't show the pre-mutation snapshot.
 */
export function softRevalidateDashboardCache(): void {
  revalidateTag(DASHBOARD_CACHE_TAG, "max");
  if (snapshotStoreEnabled() && !isMockDataEnabled()) {
    after(() => rebuildSnapshotQuietly());
  }
}

/** One rebuild at a time per instance (bulk approve fires several mutations). */
let rebuildInFlight: Promise<void> | null = null;

function rebuildSnapshotQuietly(): Promise<void> {
  rebuildInFlight ??= loadDashboardFresh()
    .then(() => console.info("[bug-review] snapshot rebuilt"))
    .catch((error) =>
      console.warn(
        "[bug-review] snapshot rebuild failed:",
        error instanceof Error ? error.message : error,
      ),
    )
    .finally(() => {
      rebuildInFlight = null;
    });
  return rebuildInFlight;
}

/** Force a fresh GitHub round-trip and repopulate the warm cache. */
export async function loadDashboardFresh(): Promise<DashboardPayload> {
  invalidateDashboardCache();
  lastLoadWasFresh = false;
  return loadDashboardCached();
}

export type VisitLoadResult = {
  payload: DashboardPayload;
  /** True when this request ran a GitHub (or mock) fetch rather than a pure hit. */
  servedFresh: boolean;
  /** Milliseconds spent waiting for the payload on this request. */
  waitMs: number;
  /** Age of the snapshot at serve time. */
  ageMs: number;
};

/**
 * Page / API visit path: return the ready snapshot immediately. If it is older
 * than {@link DASHBOARD_SOFT_STALE_SECONDS}, schedule a background refresh.
 */
export async function loadDashboardForVisit(): Promise<VisitLoadResult> {
  lastLoadWasFresh = false;
  const started = Date.now();

  // Durable Blob snapshot first: never evicted, survives deploys.
  const stored = isMockDataEnabled()
    ? null
    : await readSnapshot<DashboardPayload>();
  if (stored) {
    const waitMs = Date.now() - started;
    const ageMs = snapshotAgeMs(stored.refreshedAt);
    console.info(
      `[bug-review] visit served=blob wait=${waitMs}ms age=${Math.round(ageMs)}ms`,
    );
    if (ageMs >= DASHBOARD_SOFT_STALE_SECONDS * 1000) {
      after(() => rebuildSnapshotQuietly());
    }
    return { payload: stored, servedFresh: false, waitMs, ageMs };
  }

  const payload = await loadDashboardCached();
  const waitMs = Date.now() - started;
  const servedFresh = lastLoadWasFresh;
  const ageMs = snapshotAgeMs(payload.refreshedAt);

  console.info(
    `[bug-review] visit served=${servedFresh ? "fresh" : "snapshot"} wait=${waitMs}ms age=${Math.round(ageMs)}ms`,
  );

  if (ageMs >= DASHBOARD_SOFT_STALE_SECONDS * 1000) {
    after(async () => {
      try {
        revalidateTag(DASHBOARD_CACHE_TAG, "max");
        await loadDashboardCached();
        console.info("[bug-review] background refresh completed");
      } catch (error) {
        console.warn(
          "[bug-review] background refresh failed:",
          error instanceof Error ? error.message : error,
        );
      }
    });
  }

  return { payload, servedFresh, waitMs, ageMs };
}

export type WarmResult = {
  warmed: boolean;
  reason: "fresh" | "refreshed" | "error";
  ageMs: number;
  refreshMs?: number;
};

/**
 * Keep the snapshot warm. No-op when younger than
 * {@link DASHBOARD_WARM_MIN_AGE_SECONDS} unless `force` (trusted callers such
 * as the scan / fix jobs right after they change issues or PRs). Never
 * returns dashboard contents.
 */
export async function warmDashboardSnapshot(
  options: { force?: boolean } = {},
): Promise<WarmResult> {
  lastLoadWasFresh = false;
  let ageMs = Number.POSITIVE_INFINITY;
  if (!options.force) {
    const current = await loadDashboardCached();
    ageMs = snapshotAgeMs(current.refreshedAt);
  }

  if (ageMs < DASHBOARD_WARM_MIN_AGE_SECONDS * 1000) {
    console.info(
      `[bug-review] warm skipped age=${Math.round(ageMs)}ms (min=${DASHBOARD_WARM_MIN_AGE_SECONDS * 1000}ms)`,
    );
    return { warmed: false, reason: "fresh", ageMs };
  }

  const started = Date.now();
  try {
    await loadDashboardFresh();
    const refreshMs = Date.now() - started;
    console.info(`[bug-review] warm refreshed in ${refreshMs}ms`);
    return { warmed: true, reason: "refreshed", ageMs, refreshMs };
  } catch (error) {
    console.warn(
      "[bug-review] warm refresh failed:",
      error instanceof Error ? error.message : error,
    );
    return { warmed: false, reason: "error", ageMs };
  }
}
