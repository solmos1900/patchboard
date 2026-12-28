import "server-only";

import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { readJson, writeJson } from "./blob-json";

export type StoredPasskey = {
  id: string;
  publicKey: string; // base64url
  counter: number;
};

const PATH = "patchboard/passkeys.json";
const CHALLENGE_COOKIE = "patchboard_challenge";

export const readPasskeys = () => readJson<StoredPasskey[]>(PATH, []);
export const savePasskeys = (all: StoredPasskey[]) =>
  writeJson(PATH, all.slice(-10));

/** Passkeys are bound to the site they were created on. */
export function relyingParty(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  const proto =
    request.headers.get("x-forwarded-proto") ?? url.protocol.slice(0, -1);
  return { id: host.split(":")[0], origin: `${proto}://${host}` };
}

const secret = () =>
  new TextEncoder().encode(
    `passkey-challenge:${process.env.DASHBOARD_PASSWORD}`,
  );

export async function setChallenge(challenge: string, purpose: string) {
  const token = await new SignJWT({ challenge, purpose })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("5m")
    .sign(secret());
  (await cookies()).set(CHALLENGE_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/auth/passkey",
    maxAge: 300,
  });
}

/** Read and clear the pending challenge. */
export async function takeChallenge(purpose: string): Promise<string | null> {
  const jar = await cookies();
  const token = jar.get(CHALLENGE_COOKIE)?.value;
  jar.set(CHALLENGE_COOKIE, "", { path: "/api/auth/passkey", maxAge: 0 });
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload.purpose === purpose ? String(payload.challenge) : null;
  } catch {
    return null;
  }
}
