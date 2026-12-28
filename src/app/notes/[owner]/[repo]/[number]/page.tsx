import { connection } from "next/server";
import { ItemPage, ItemProblem } from "@/components/item-page";
import { NoteDetailView } from "@/components/note-detail";
import { getNote, parseRef, type NoteDetail } from "@/lib/notes-github";

type Params = Promise<{ owner: string; repo: string; number: string }>;

async function NoteData({ params }: { params: Params }) {
  await connection();
  const { owner, repo, number } = await params;
  const ref = parseRef(owner, repo, number);
  let note: NoteDetail | null = null;
  try {
    if (ref) note = await getNote(ref.repo, ref.number);
  } catch (error) {
    console.warn("[patchboard] note failed:", error);
    return (
      <ItemProblem>Couldn&apos;t load this note. Go back and retry.</ItemProblem>
    );
  }
  if (!note) return <ItemProblem>This isn&apos;t one of your notes.</ItemProblem>;
  return <NoteDetailView note={note} />;
}

export default function NotePage({ params }: { params: Params }) {
  return (
    <ItemPage back="/" backLabel="Notes">
      <NoteData params={params} />
    </ItemPage>
  );
}
