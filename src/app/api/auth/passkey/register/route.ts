import { OWNER_NAME } from "@/config";
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { blobEnabled } from "@/lib/blob-json";
import {
  readPasskeys,
  relyingParty,
  savePasskeys,
  setChallenge,
  takeChallenge,
} from "@/lib/passkeys";

/** Adding a passkey requires being signed in (checked here as well). */
async function guard() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!blobEnabled()) {
    return NextResponse.json(
      { error: "Connect a Vercel Blob store to use Face ID." },
      { status: 503 },
    );
  }
  return null;
}

export async function GET(request: Request) {
  const denied = await guard();
  if (denied) return denied;
  const existing = await readPasskeys();
  const options = await generateRegistrationOptions({
    rpName: "Patchboard",
    rpID: relyingParty(request).id,
    userName: OWNER_NAME.toLowerCase(),
    attestationType: "none",
    excludeCredentials: existing.map((p) => ({ id: p.id })),
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "required",
    },
  });
  await setChallenge(options.challenge, "register");
  return NextResponse.json(options);
}

export async function POST(request: Request) {
  const denied = await guard();
  if (denied) return denied;
  const challenge = await takeChallenge("register");
  if (!challenge) {
    return NextResponse.json({ error: "Try again." }, { status: 400 });
  }
  const rp = relyingParty(request);
  try {
    const result = await verifyRegistrationResponse({
      response: await request.json(),
      expectedChallenge: challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.id,
    });
    if (!result.verified) throw new Error("not verified");
    const { credential } = result.registrationInfo;
    const others = (await readPasskeys()).filter((p) => p.id !== credential.id);
    await savePasskeys([
      ...others,
      {
        id: credential.id,
        publicKey: Buffer.from(credential.publicKey).toString("base64url"),
        counter: credential.counter,
      },
    ]);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Could not set up Face ID." },
      { status: 400 },
    );
  }
}
