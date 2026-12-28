import { NextResponse } from "next/server";
import { alertFromEvent, verifySignature } from "@/lib/github-events";
import { sendAlert } from "@/lib/push";

/** Public path: authenticated by GitHub's signature, not the session. */
export async function POST(request: Request) {
  const secret = process.env.GITHUB_WEBHOOK_SECRET?.trim();
  const raw = await request.text();
  if (
    !secret ||
    !verifySignature(raw, request.headers.get("x-hub-signature-256"), secret)
  ) {
    return NextResponse.json({ error: "Bad signature" }, { status: 401 });
  }
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json(
      { error: "Set the webhook content type to application/json" },
      { status: 400 },
    );
  }
  const alert = alertFromEvent(
    request.headers.get("x-github-event") ?? "",
    payload,
  );
  if (!alert) return NextResponse.json({ ignored: true });
  return NextResponse.json({ sent: await sendAlert(alert) });
}
