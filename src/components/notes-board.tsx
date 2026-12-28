"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { NotePills, NoteStatusPill } from "@/components/note-pills";
import { NotificationsButton } from "@/components/notifications-button";
import { PasskeySetup } from "@/components/passkey-buttons";
import { RelativeTime } from "@/components/relative-time";
import { useReadNotes } from "@/hooks/use-read-notes";
import { isUnread, noteKey } from "@/lib/note-read";
import {
  NOTE_SECTIONS,
  needsYou,
  notePath,
} from "@/lib/note-status";
import type { Note } from "@/lib/notes-github";
import { cn } from "@/lib/utils";

function NoteRow({ note, unread }: { note: Note; unread: boolean }) {
  return (
    <li>
      <Link
        href={notePath(note.repo, note.number)}
        className={cn(
          "flex min-h-16 items-center gap-3 rounded-xl border bg-white px-4 py-3 active:bg-slate-50",
          needsYou(note.status) ? "border-teal-400" : "border-slate-200",
        )}
      >
        <span className="min-w-0 flex-1">
          <NotePills repoName={note.repoName} type={note.type} />
          <span
            className={cn(
              "mt-1.5 block break-words text-slate-900",
              unread ? "font-bold" : "font-medium",
            )}
          >
            {unread && (
              <>
                <span
                  aria-hidden
                  className="mr-2 inline-block size-2.5 rounded-full bg-teal-600"
                />
                <span className="sr-only">Unread: </span>
              </>
            )}
            {note.title}
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-2">
            <NoteStatusPill status={note.status} />
            <RelativeTime
              value={note.updatedAt}
              className="text-xs text-slate-500"
            />
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-slate-400" />
      </Link>
    </li>
  );
}

export function NotesBoard({
  notes,
  error,
}: {
  notes: Note[] | null;
  error: string | null;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const { read } = useReadNotes();
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {notes === null ? (
        !error && <p className="text-sm text-slate-500">Loading your notes…</p>
      ) : notes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center">
          <p className="font-medium text-slate-800">No notes yet</p>
          <p className="mt-1 text-sm text-slate-500">
            Tap Add when you notice a bug or want a change.
          </p>
        </div>
      ) : (
        NOTE_SECTIONS.map(({ title, statuses }) => {
          const inSection = notes.filter((n) => statuses.includes(n.status));
          if (!inSection.length) return null;
          return (
            <section key={title}>
              <h2 className="mb-2 text-sm font-semibold text-slate-600">
                {title}{" "}
                <span className="font-normal text-slate-500 tabular-nums">
                  {inSection.length}
                </span>
              </h2>
              <ul className="space-y-2">
                {inSection.map((note) => {
                  const key = noteKey(note.repo, note.number);
                  return (
                    <NoteRow
                      key={key}
                      note={note}
                      unread={!!read && isUnread(read, key, note.result)}
                    />
                  );
                })}
              </ul>
            </section>
          );
        })
      )}

      {/* Gone once there is nothing left to set up. */}
      <section className="hidden border-t border-slate-200 pt-4 has-[button]:block">
        <h2 className="mb-2 text-sm font-medium text-slate-500">This phone</h2>
        <div className="flex flex-wrap gap-2">
          <PasskeySetup onMessage={setMessage} />
          <NotificationsButton onMessage={setMessage} />
        </div>
      </section>
      {message && (
        <p role="status" className="text-sm text-slate-700">
          {message}
        </p>
      )}
    </div>
  );
}
