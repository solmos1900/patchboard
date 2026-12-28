import { appName } from "@/lib/client-api";
import { noteStatusClass } from "@/lib/labels";
import { NOTE_STATUS_LABEL, type NoteStatus } from "@/lib/note-status";
import type { NoteType } from "@/lib/notes";

const pill = "rounded-full border px-2 py-0.5 text-xs font-medium";

/** Which app, and whether it is a bug, feature or change. */
export function NotePills({
  repoName,
  type,
}: {
  repoName: string;
  type: NoteType | null;
}) {
  return (
    <span className="flex flex-wrap gap-1.5">
      <span className={`${pill} border-slate-200 bg-slate-100 text-slate-700`}>
        {appName(repoName)}
      </span>
      {type && (
        <span className={`${pill} border-slate-300 text-slate-600`}>
          {type[0].toUpperCase() + type.slice(1)}
        </span>
      )}
    </span>
  );
}

export function NoteStatusPill({ status }: { status: NoteStatus }) {
  return (
    <span className={`${pill} inline-block ${noteStatusClass(status)}`}>
      {NOTE_STATUS_LABEL[status]}
    </span>
  );
}
