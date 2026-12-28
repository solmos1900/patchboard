/**
 * Lightweight abuse guard for /api/warm when no shared secret is configured.
 * Per-isolate memory is enough — serverless instances are short-lived.
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

/** Max warm attempts per key inside the window when unauthenticated. */
export const WARM_RATE_LIMIT = 3;
export const WARM_RATE_WINDOW_MS = 60_000;

export function warmRateLimitAllow(key: string, now = Date.now()): boolean {
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WARM_RATE_WINDOW_MS });
    return true;
  }
  if (existing.count >= WARM_RATE_LIMIT) return false;
  existing.count += 1;
  return true;
}

export function clientKeyFromRequest(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip") || "unknown";
}

/**
 * Optional shared secret. When unset, the endpoint still works but is
 * rate-limited. Never log the secret value.
 */
export function warmSecretConfigured(): boolean {
  return Boolean(process.env.DASHBOARD_WARM_SECRET?.trim());
}

export function warmSecretMatches(request: Request): boolean {
  const expected = process.env.DASHBOARD_WARM_SECRET?.trim();
  if (!expected) return false;

  const header = request.headers.get("authorization") || "";
  const bearer = header.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  const alt = request.headers.get("x-dashboard-warm-secret")?.trim();
  const provided = bearer || alt || "";
  if (!provided || provided.length !== expected.length) return false;

  // Constant-time-ish compare for equal-length strings.
  let mismatch = 0;
  for (let i = 0; i < expected.length; i += 1) {
    mismatch |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return mismatch === 0;
}

/** Vercel Cron Jobs send this header on scheduled invocations. */
export function isVercelCronRequest(request: Request): boolean {
  return request.headers.get("x-vercel-cron") === "1";
}

/**
 * Trusted warm callers skip the unauthenticated rate limit:
 * optional shared secret, or Vercel's daily cron header.
 */
export function warmCallerTrusted(request: Request): boolean {
  return warmSecretMatches(request) || isVercelCronRequest(request);
}
