import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { Dashboard } from "@/components/dashboard";
import { DashboardSkeleton } from "@/components/dashboard-skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { loadDashboardForVisit } from "@/lib/cache";
import { computeCounts } from "@/lib/issue-utils";

async function DashboardData() {
  // Opt into request-time rendering so auth cookies / env are available.
  await connection();

  let payload;
  let loadError: string | null = null;

  try {
    // Serve the ready snapshot immediately; soft-stale ages refresh in background.
    const visit = await loadDashboardForVisit();
    payload = visit.payload;
  } catch (error) {
    loadError =
      error instanceof Error ? error.message : "Failed to load dashboard data";
  }

  if (loadError || !payload) {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-16">
        <Alert variant="destructive">
          <AlertTitle>Could not load the dashboard</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>{loadError}</p>
            <p className="text-sm opacity-90">
              Check <code className="font-mono text-xs">GITHUB_TOKEN</code>, or
              set <code className="font-mono text-xs">USE_MOCK_DATA=1</code> to
              preview the UI.
            </p>
            <Link
              href="/"
              className="inline-flex h-7 items-center rounded-lg border border-border bg-white px-2.5 text-[0.8rem] font-medium hover:bg-muted"
            >
              Try again
            </Link>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const counts = computeCounts(payload.issues);

  return (
    <Dashboard
      initialIssues={payload.issues}
      initialCounts={counts}
      initialOpenPrs={payload.openPrs}
      initialRecentPrs={payload.recentPrs}
      initialSummary={payload.summary}
      isMock={payload.mock}
    />
  );
}

export default function HomePage() {
  return (
    <main className="flex-1">
      {/* Shell paints immediately; GitHub data streams in behind the skeleton. */}
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardData />
      </Suspense>
    </main>
  );
}
