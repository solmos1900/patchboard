import { NextResponse } from "next/server";
import { connection } from "next/server";
import { loadDashboardForVisit, serverTimingHeader } from "@/lib/cache";
import { computeCounts } from "@/lib/issue-utils";

export async function GET() {
  await connection();
  try {
    const visit = await loadDashboardForVisit();
    const payload = visit.payload;
    const response = NextResponse.json({
      issues: payload.issues,
      counts: computeCounts(payload.issues),
      refreshedAt: payload.refreshedAt,
      mock: payload.mock,
    });
    response.headers.set(
      "Server-Timing",
      serverTimingHeader({
        dashboard: visit.waitMs,
        age: visit.ageMs,
      }),
    );
    response.headers.set(
      "X-Dashboard-Cache",
      visit.servedFresh ? "fresh" : "snapshot",
    );
    return response;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load issues";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
