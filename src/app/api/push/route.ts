import { NextResponse } from "next/server";
import { addSubscription, pushPublicKey, sendAlert } from "@/lib/push";

export async function GET() {
  return NextResponse.json({ publicKey: pushPublicKey() });
}

export async function POST(request: Request) {
  if (!pushPublicKey()) {
    return NextResponse.json(
      { error: "Notifications are not set up yet." },
      { status: 503 },
    );
  }
  const sub = await request.json().catch(() => null);
  if (
    !sub?.endpoint?.startsWith?.("https://") ||
    !sub.keys?.p256dh ||
    !sub.keys?.auth
  ) {
    return NextResponse.json({ error: "Invalid subscription" }, { status: 400 });
  }
  try {
    if (await addSubscription(sub)) {
      await sendAlert({
        title: "Patchboard alerts are on",
        body: "You'll hear when plans and pull requests are ready.",
        url: "/",
      });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
