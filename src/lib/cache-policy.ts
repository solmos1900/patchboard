/**
 * Cache timing policy for the dashboard snapshot (no server-only imports —
 * safe for unit tests).
 */

/**
 * How long a snapshot may live in the Vercel Data Cache (stale-while-revalidate).
 * Long enough that visits after hours of idle still hit a persisted snapshot
 * instead of a cold GitHub refetch. Speed comes from caching, not frequent cron.
 */
export const DASHBOARD_CACHE_SECONDS = 24 * 60 * 60;

/**
 * Age after which a visit still serves the snapshot but refreshes in background.
 * Data only changes when the scan / fix jobs run (every other day) or on
 * Approve / Comment (which soft-revalidate themselves), so a 2-minute window
 * just re-ran the full GitHub fan-out on nearly every visit.
 */
export const DASHBOARD_SOFT_STALE_SECONDS = 60 * 60;

/** Warm endpoint is a no-op when the snapshot is younger than this. */
export const DASHBOARD_WARM_MIN_AGE_SECONDS = 90 * 60;

export function snapshotAgeMs(refreshedAt: string, now = Date.now()): number {
  const t = new Date(refreshedAt).getTime();
  if (Number.isNaN(t)) return Number.POSITIVE_INFINITY;
  return Math.max(0, now - t);
}

/** Build a Server-Timing value (no secrets). */
export function serverTimingHeader(parts: Record<string, number>): string {
  return Object.entries(parts)
    .map(([name, ms]) => `${name};dur=${Math.max(0, Math.round(ms))}`)
    .join(", ");
}
