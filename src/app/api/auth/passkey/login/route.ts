import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, createSessionToken } from "@/lib/auth";
import { blobEnabled } from "@/lib/blob-json";
import {
  readPasskeys,
  relyingParty,
  savePasskeys,
  setChallenge,
  takeChallenge,
} from "@/lib/passkeys";
import { sessionCookieOptions } from "@/lib/session";

const unavailable = () =>
  NextResponse.json({ error: "Face ID is not set up." }, { status: 404 });

export async function GET(request: Request) {
  if (!blobEnabled() || !process.env.DASHBOARD_PASSWORD) return unavailable();
  const passkeys = await readPasskeys();
  if (!passkeys.length) return unavailable();
  const options = await generateAuthenticationOptions({
    rpID: relyingParty(request).id,
    allowCredentials: passkeys.map((p) => ({ id: p.id })),
    userVerification: "required",
  });
  await setChallenge(options.challenge, "login");
  return NextResponse.json(options);
}

export async function POST(request: Request) {
  if (!blobEnabled() || !process.env.DASHBOARD_PASSWORD) return unavailable();
  const challenge = await takeChallenge("login");
  const response = await request.json().catch(() => null);
  const passkeys = await readPasskeys();
  const passkey = passkeys.find((p) => p.id === response?.id);
  if (!challenge || !passkey) {
    return NextResponse.json({ error: "Sign-in failed." }, { status: 401 });
  }
  const rp = relyingParty(request);
  try {
    const result = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.id,
      credential: {
        id: passkey.id,
        publicKey: new Uint8Array(Buffer.from(passkey.publicKey, "base64url")),
        counter: passkey.counter,
      },
    });
    if (!result.verified) throw new Error("not verified");
    passkey.counter = result.authenticationInfo.newCounter;
    await savePasskeys(passkeys);
  } catch {
    return NextResponse.json({ error: "Sign-in failed." }, { status: 401 });
  }
  const done = NextResponse.json({ ok: true });
  done.cookies.set(
    SESSION_COOKIE,
    await createSessionToken(),
    sessionCookieOptions(),
  );
  return done;
}
