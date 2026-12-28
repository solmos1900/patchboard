/**
 * Slows down password guessing. Counts are kept in memory, so each server
 * instance has its own: a long password is still the real protection.
 */
type Bucket = { count: number; resetAt: number };

const failures = new Map<string, Bucket>();

export const LOGIN_FAILURE_LIMIT = 10;
export const LOGIN_WINDOW_MS = 15 * 60_000;

export function loginBlocked(key: string, now = Date.now()): boolean {
  const bucket = failures.get(key);
  return !!bucket && bucket.resetAt > now && bucket.count >= LOGIN_FAILURE_LIMIT;
}

export function recordLoginFailure(key: string, now = Date.now()): void {
  const bucket = failures.get(key);
  if (!bucket || bucket.resetAt <= now) {
    failures.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    bucket.count += 1;
  }
}
