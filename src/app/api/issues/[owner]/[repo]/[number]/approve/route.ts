import { NextResponse } from "next/server";
import { softRevalidateDashboardCache } from "@/lib/cache";
import { approveIssue } from "@/lib/github";
import { findMockIssue, mockApprove } from "@/lib/mock-data";
import { isMockDataEnabled } from "@/lib/issues";
import { notifyFixBot } from "@/lib/fix-webhook";

type Params = { params: Promise<{ owner: string; repo: string; number: string }> };

export async function POST(_request: Request, { params }: Params) {
  const { owner, repo, number: numberRaw } = await params;
  const number = Number(numberRaw);

  if (!Number.isFinite(number)) {
    return NextResponse.json({ error: "Invalid issue number" }, { status: 400 });
  }

  const repoFull = `${owner}/${repo}`;

  try {
    if (isMockDataEnabled()) {
      const found = findMockIssue(owner, repo, number);
      if (!found) {
        return NextResponse.json({ error: "Issue not found" }, { status: 404 });
      }
      const issue = mockApprove(found.id);
      softRevalidateDashboardCache();
      // Notify after approval succeeds; failure must not undo approval.
      const notify = await notifyFixBot({ repo: repoFull, issue: number });
      return NextResponse.json({ issue, notify });
    }

    await approveIssue(owner, repo, number);
    softRevalidateDashboardCache();
    const notify = await notifyFixBot({ repo: repoFull, issue: number });
    return NextResponse.json({ ok: true, notify });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to approve issue";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
