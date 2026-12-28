import { jwtVerify } from "jose";
import { cookies } from "next/headers";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession } from "./session";

export { SESSION_COOKIE };

function getPassword(): string {
  const password = process.env.DASHBOARD_PASSWORD;
  if (!password) {
    throw new Error("DASHBOARD_PASSWORD is not set");
  }
  return password;
}

function getSecret(): Uint8Array {
  const password = getPassword();
  return new TextEncoder().encode(`bug-review:${password}`);
}

export async function createSessionToken(): Promise<string> {
  return signSession(getSecret());
}

export async function verifySessionToken(
  token: string | undefined,
): Promise<boolean> {
  if (!token) return false;
  try {
    await jwtVerify(token, getSecret());
    return true;
  } catch {
    return false;
  }
}

export async function isAuthenticated(): Promise<boolean> {
  const jar = await cookies();
  return verifySessionToken(jar.get(SESSION_COOKIE)?.value);
}

export function verifyPassword(input: string): boolean {
  try {
    return input === getPassword();
  } catch {
    return false;
  }
}

export { SESSION_TTL_SECONDS };
