import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";
import {
  SESSION_COOKIE,
  sessionCookieOptions,
  shouldRenew,
  signSession,
} from "@/lib/session";

function getSecret(): Uint8Array {
  const password = process.env.DASHBOARD_PASSWORD ?? "";
  return new TextEncoder().encode(`bug-review:${password}`);
}

/** The session's issue time, or null when missing, expired or forged. */
async function sessionIssuedAt(request: NextRequest): Promise<number | null> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token || !process.env.DASHBOARD_PASSWORD) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret());
    return payload.iat ?? 0;
  } catch {
    return null;
  }
}

/**
 * Paths that work without a session. Webhooks verify their own signature; the
 * manifest, worker and icons are fetched by iOS without cookies.
 */
const PUBLIC_PATHS = new Set([
  "/login",
  "/api/warm",
  "/api/webhooks/github",
  "/api/auth/passkey/login",
  "/favicon.ico",
  "/manifest.webmanifest",
  "/sw.js",
  "/apple-icon",
  "/icon",
]);

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    PUBLIC_PATHS.has(pathname) ||
    pathname.startsWith("/api/auth/login") ||
    pathname.startsWith("/_next")
  ) {
    return NextResponse.next();
  }

  // If no password configured and mock mode, allow through for local preview
  if (!process.env.DASHBOARD_PASSWORD) {
    if (process.env.USE_MOCK_DATA === "1" || process.env.USE_MOCK_DATA === "true") {
      return NextResponse.next();
    }
    // Without password in production-ish setups, force login page with message
    if (!pathname.startsWith("/api/")) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("error", "missing_password");
      return NextResponse.redirect(url);
    }
  }

  const issuedAt = await sessionIssuedAt(request);
  const ok = issuedAt !== null;

  if (!ok) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  const response = NextResponse.next();
  // Sliding session: using the app keeps you signed in. Never on logout.
  if (pathname !== "/api/auth/logout" && shouldRenew(issuedAt)) {
    response.cookies.set(
      SESSION_COOKIE,
      await signSession(getSecret()),
      sessionCookieOptions(),
    );
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
