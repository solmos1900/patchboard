import { NextResponse } from "next/server";
import { isMockDataEnabled } from "@/lib/issues";
import { parseNoteInput } from "@/lib/notes";
import { errorResponse } from "@/lib/task";
import { createNote, listNotes } from "@/lib/notes-github";

export async function GET() {
  if (isMockDataEnabled()) return NextResponse.json({ notes: [], failed: [] });
  try {
    return NextResponse.json(await listNotes());
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  const parsed = parseNoteInput(await request.json().catch(() => null));
  if ("error" in parsed) {
    return NextResponse.json(parsed, { status: 400 });
  }
  if (isMockDataEnabled()) {
    return NextResponse.json(
      { error: "Mock mode: notes are not saved." },
      { status: 400 },
    );
  }
  try {
    return NextResponse.json({ note: await createNote(parsed.note) });
  } catch (error) {
    return errorResponse(error);
  }
}
