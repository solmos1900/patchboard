import { NextResponse } from "next/server";
import { softRevalidateDashboardCache } from "@/lib/cache";
import { isMockDataEnabled } from "@/lib/issues";
import {
  closeItem,
  mergePull,
  parseRef,
  requireOwnPull,
  saveSession,
  sendFeedback,
} from "@/lib/notes-github";
import { UserError, errorResponse, fireTask, requireTask } from "@/lib/task";

type Params = { params: Promise<{ owner: string; repo: string; number: string }> };

/** Act on one pull request: merge, ask for changes, or close. */
export async function POST(request: Request, { params }: Params) {
  const { owner, repo, number } = await params;
  const ref = parseRef(owner, repo, number);
  const body = (await request.json().catch(() => ({}))) as {
    action?: string;
    comment?: string;
    sha?: string;
  };
  try {
    if (isMockDataEnabled()) {
      throw new UserError("Mock mode: nothing is saved.");
    }
    if (!ref) throw new UserError("Unknown pull request.", 404);
    if (body.action === "merge") {
      if (!/^[0-9a-f]{40}$/.test(body.sha ?? "")) {
        throw new UserError("Reload and try again.");
      }
      await mergePull(ref.repo, ref.number, body.sha!);
    } else if (body.action === "close") {
      await closeItem(ref.repo, ref.number);
    } else if (body.action === "changes") {
      const comment = String(body.comment ?? "").trim().slice(0, 8000);
      if (!comment) throw new UserError("Say what to change.");
      requireTask();
      await requireOwnPull(ref.repo, ref.number);
      await sendFeedback(ref.repo, ref.number, comment);
      const session = await fireTask("revise", ref.repo.fullName, ref.number);
      await saveSession(ref.repo, ref.number, session);
    } else {
      throw new UserError("Unknown action.");
    }
    softRevalidateDashboardCache();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
