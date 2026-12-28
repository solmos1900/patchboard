import { NextResponse } from "next/server";
import { softRevalidateDashboardCache } from "@/lib/cache";
import {
  commentOnIssue,
  isIssueApproved,
  markNeedsFollowUp,
} from "@/lib/github";
import { findMockIssue, mockComment } from "@/lib/mock-data";
import { isMockDataEnabled } from "@/lib/issues";
import { notifyReviseBot } from "@/lib/revise-webhook";

type Params = { params: Promise<{ owner: string; repo: string; number: string }> };

export async function POST(request: Request, { params }: Params) {
  const { owner, repo, number: numberRaw } = await params;
  const number = Number(numberRaw);
  const repoFull = `${owner}/${repo}`;

  if (!Number.isFinite(number)) {
    return NextResponse.json({ error: "Invalid issue number" }, { status: 400 });
  }

  try {
    const body = (await request.json()) as { body?: string };
    const comment = (body.body ?? "").trim();
    if (!comment) {
      return NextResponse.json(
        { error: "Comment cannot be empty." },
        { status: 400 },
      );
    }

    if (isMockDataEnabled()) {
      const found = findMockIssue(owner, repo, number);
      if (!found) {
        return NextResponse.json({ error: "Issue not found" }, { status: 404 });
      }
      const result = mockComment(found.id, comment);
      softRevalidateDashboardCache();
      let reviseNotify = result.reviseNotify;
      if (result.markedFollowUp) {
        // Notify after comment + label succeed; failure must not undo the comment.
        reviseNotify = await notifyReviseBot({
          repo: repoFull,
          issue: number,
          commentId: result.commentId,
          commentUrl: result.commentUrl,
          comment,
        });
      }
      return NextResponse.json({
        ...result,
        reviseNotify,
        latestComment: comment,
        latestCommentUrl: result.commentUrl,
      });
    }

    const posted = await commentOnIssue(owner, repo, number, comment);

    const approved = await isIssueApproved(owner, repo, number);
    let markedFollowUp = false;
    let reviseNotify: "skipped" | "ok" | "failed" = "skipped";
    if (!approved) {
      await markNeedsFollowUp(owner, repo, number);
      markedFollowUp = true;
      // Notify after comment + label succeed; failure must not undo the comment.
      reviseNotify = await notifyReviseBot({
        repo: repoFull,
        issue: number,
        commentId: posted.id,
        commentUrl: posted.htmlUrl,
        comment,
      });
    }

    softRevalidateDashboardCache();
    return NextResponse.json({
      ok: true,
      markedFollowUp,
      reviseNotify,
      latestComment: comment,
      latestCommentUrl: posted.htmlUrl,
      commentId: posted.id,
      commentUrl: posted.htmlUrl,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to post comment";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
