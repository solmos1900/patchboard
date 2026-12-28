import { NextResponse } from "next/server";
import { connection } from "next/server";
import { loadDashboardFresh, serverTimingHeader } from "@/lib/cache";
import { computeCounts } from "@/lib/issue-utils";

/**
 * Manual Refresh / pull-to-refresh: hard-expire the snapshot, re-fetch GitHub,
 * and return fresh data so "last refreshed" stays accurate.
 */
export async function POST() {
  await connection();
  const started = Date.now();
  try {
    const payload = await loadDashboardFresh();
    const response = NextResponse.json({
      issues: payload.issues,
      counts: computeCounts(payload.issues),
      open: payload.openPrs,
      recent: payload.recentPrs,
      summary: payload.summary,
      refreshedAt: payload.refreshedAt,
      mock: payload.mock,
    });
    response.headers.set(
      "Server-Timing",
      serverTimingHeader({ refresh: Date.now() - started }),
    );
    response.headers.set("X-Dashboard-Cache", "fresh");
    return response;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to refresh dashboard";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
