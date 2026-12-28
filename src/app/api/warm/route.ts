import { NextResponse } from "next/server";
import { connection } from "next/server";
import { serverTimingHeader, warmDashboardSnapshot } from "@/lib/cache";
import {
  clientKeyFromRequest,
  warmCallerTrusted,
  warmRateLimitAllow,
  warmSecretConfigured,
  warmSecretMatches,
} from "@/lib/warm-guard";

/**
 * Keep / refresh the dashboard snapshot.
 * - Never returns dashboard data (only ok / warmed / reason).
 * - No-op when the snapshot is younger than ~90 minutes.
 * - Optional `DASHBOARD_WARM_SECRET`, or Vercel cron (`x-vercel-cron: 1`).
 *   Without those, the endpoint still works but is rate-limited.
 * - GET is supported so Hobby's once-daily Vercel cron can hit this path.
 * - `?force=1` with the shared secret refreshes regardless of age — the scan /
 *   fix jobs call it after changing issues or PRs. (Not the cron header alone:
 *   anyone can send that.)
 */
async function handleWarm(request: Request) {
  await connection();

  const trusted = warmCallerTrusted(request);
  const hasSecret = warmSecretConfigured();

  // If a shared secret is configured, require trust (secret or Vercel cron).
  if (hasSecret && !trusted) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!trusted) {
    const key = clientKeyFromRequest(request);
    if (!warmRateLimitAllow(key)) {
      return NextResponse.json(
        { error: "Too many warm requests" },
        { status: 429 },
      );
    }
  }

  const started = Date.now();
  try {
    const force =
      warmSecretMatches(request) &&
      new URL(request.url).searchParams.get("force") === "1";
    const result = await warmDashboardSnapshot({ force });
    const response = NextResponse.json({
      ok: true,
      warmed: result.warmed,
      reason: result.reason,
    });
    response.headers.set(
      "Server-Timing",
      serverTimingHeader({
        warm: Date.now() - started,
        age: result.ageMs,
        ...(result.refreshMs != null ? { refresh: result.refreshMs } : {}),
      }),
    );
    return response;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to warm dashboard";
    // Never include tokens or env values in the body.
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return handleWarm(request);
}

export async function GET(request: Request) {
  return handleWarm(request);
}
