import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  createSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { loginBlocked, recordLoginFailure } from "@/lib/login-guard";
import { sessionCookieOptions } from "@/lib/session";
import { clientKeyFromRequest } from "@/lib/warm-guard";

export async function POST(request: Request) {
  try {
    const client = clientKeyFromRequest(request);
    if (loginBlocked(client)) {
      return NextResponse.json(
        { error: "Too many wrong passwords. Try again in 15 minutes." },
        { status: 429 },
      );
    }

    const body = (await request.json()) as { password?: string };
    const password = body.password ?? "";

    if (!process.env.DASHBOARD_PASSWORD) {
      return NextResponse.json(
        { error: "DASHBOARD_PASSWORD is not configured on the server." },
        { status: 500 },
      );
    }

    if (!verifyPassword(password)) {
      recordLoginFailure(client);
      return NextResponse.json({ error: "Incorrect password." }, { status: 401 });
    }

    const token = await createSessionToken();
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    return response;
  } catch {
    return NextResponse.json({ error: "Login failed." }, { status: 500 });
  }
}
