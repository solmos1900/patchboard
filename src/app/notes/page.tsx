import { NotesView } from "@/components/notes-view";

export const metadata = { title: "Notes · Patchboard" };

export default function NotesPage() {
  return (
    <main className="flex-1">
      <NotesView />
    </main>
  );
}
