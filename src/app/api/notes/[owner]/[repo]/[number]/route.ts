import { NextResponse } from "next/server";
import { GREENLIGHT_MODES } from "@/lib/greenlight";
import {
  closeItem,
  markStage,
  parseRef,
  requireOwnNote,
  requirePlan,
  saveSession,
  sendFeedback,
} from "@/lib/notes-github";
import { UserError, errorResponse, fireTask, requireTask } from "@/lib/task";

type Params = { params: Promise<{ owner: string; repo: string; number: string }> };

/** Act on one note: start a plan or build, ask for plan changes, or close. */
export async function POST(request: Request, { params }: Params) {
  const { owner, repo, number } = await params;
  const ref = parseRef(owner, repo, number);
  const body = (await request.json().catch(() => ({}))) as {
    action?: string;
    comment?: string;
  };
  try {
    if (!ref) throw new UserError("Unknown note.", 404);
    const mode = GREENLIGHT_MODES.find((m) => m === body.action);
    const comment = String(body.comment ?? "").trim().slice(0, 8000);

    if (body.action === "close") {
      await requireOwnNote(ref.repo, ref.number);
      await closeItem(ref.repo, ref.number);
    } else if (body.action === "changes") {
      if (!comment) throw new UserError("Say what to change.");
      requireTask();
      await requireOwnNote(ref.repo, ref.number);
      await sendFeedback(ref.repo, ref.number, comment);
      const session = await fireTask("plan", ref.repo.fullName, ref.number);
      await saveSession(ref.repo, ref.number, session);
    } else if (mode) {
      requireTask();
      await requireOwnNote(ref.repo, ref.number);
      if (mode === "build") await requirePlan(ref.repo, ref.number);
      const session = await fireTask(mode, ref.repo.fullName, ref.number);
      await markStage(ref.repo.fullName, ref.number, mode);
      await saveSession(ref.repo, ref.number, session);
    } else {
      throw new UserError("Unknown action.");
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
