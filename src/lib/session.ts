import { SignJWT } from "jose";

/** Edge-safe session settings shared by middleware and route handlers. */
export const SESSION_COOKIE = "bug_review_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 90; // 90 days, sliding
const RENEW_AFTER_SECONDS = 60 * 60 * 24;

export function signSession(secret: Uint8Array): Promise<string> {
  return new SignJWT({ role: "reviewer" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secret);
}

export function shouldRenew(issuedAt: number, now = Date.now() / 1000): boolean {
  return now - issuedAt > RENEW_AFTER_SECONDS;
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}
