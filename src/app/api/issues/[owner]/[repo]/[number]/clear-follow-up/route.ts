import { NextResponse } from "next/server";
import { softRevalidateDashboardCache } from "@/lib/cache";
import { clearNeedsFollowUp } from "@/lib/github";
import { findMockIssue, mockClearFollowUp } from "@/lib/mock-data";
import { isMockDataEnabled } from "@/lib/issues";

type Params = { params: Promise<{ owner: string; repo: string; number: string }> };

export async function POST(_request: Request, { params }: Params) {
  const { owner, repo, number: numberRaw } = await params;
  const number = Number(numberRaw);

  if (!Number.isFinite(number)) {
    return NextResponse.json({ error: "Invalid issue number" }, { status: 400 });
  }

  try {
    if (isMockDataEnabled()) {
      const found = findMockIssue(owner, repo, number);
      if (!found) {
        return NextResponse.json({ error: "Issue not found" }, { status: 404 });
      }
      const issue = mockClearFollowUp(found.id);
      softRevalidateDashboardCache();
      return NextResponse.json({ issue });
    }

    await clearNeedsFollowUp(owner, repo, number);
    softRevalidateDashboardCache();
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to clear follow-up status";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
