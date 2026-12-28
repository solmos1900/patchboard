"use client";

import { ChevronDown, CircleX, FileText, Hammer, RotateCcw } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import {
  ActionMessage,
  ChangesForm,
  ConfirmButton,
  useItemAction,
  VisitLink,
} from "@/components/item-actions";
import { Markdown } from "@/components/markdown";
import { NotePills, NoteStatusPill } from "@/components/note-pills";
import { PullReview } from "@/components/pull-review";
import { Button } from "@/components/ui/button";
import { useReadNotes } from "@/hooks/use-read-notes";
import { noteKey } from "@/lib/note-read";
import { NOTE_STATUS_HINT } from "@/lib/note-status";
import type { NoteDetail } from "@/lib/notes-github";

export function NoteDetailView({ note }: { note: NoteDetail }) {
  const action = useItemAction(`/api/notes/${note.repo}/${note.number}`);
  const { status, pullDetail } = note;
  const pullOpen = pullDetail?.state === "open";
  const waiting = !pullOpen && (status === "planning" || status === "building");

  const { open } = useReadNotes();
  const key = noteKey(note.repo, note.number);
  useEffect(() => {
    if (note.result) open(key, note.result);
  }, [open, key, note.result]);

  const start = (mode: "plan" | "build") =>
    void action.run(
      { action: mode },
      mode === "plan"
        ? "Planning started. You'll get an alert when it's ready."
        : "Build started. You'll get an alert when it's ready to review.",
    );
  const primary = (mode: "plan" | "build", label: string, icon: ReactNode) => (
    <Button
      size="touch"
      disabled={action.busy}
      onClick={() => start(mode)}
    >
      {icon}
      {label}
    </Button>
  );

  return (
    <div className="space-y-6">
      <header>
        <NotePills repoName={note.repoName} type={note.type} />
        <h1 className="mt-2 mb-2 text-xl font-semibold break-words text-slate-900">
          {note.title}
        </h1>
        <NoteStatusPill status={status} />
      </header>

      <section className="space-y-3">
        {note.text !== note.title && <Markdown content={note.text} />}
        {note.screenshots.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {note.screenshots.map((path, i) => (
              <a key={path} href={`/api/screenshots/${path}`} target="_blank">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/screenshots/${path}`}
                  alt={`Screenshot ${i + 1}`}
                  className="h-40 rounded-lg border"
                />
              </a>
            ))}
          </div>
        )}
      </section>

      {note.plan && (
        <details
          open={status === "plan_ready"}
          className="group rounded-xl border border-slate-300 bg-white"
        >
          <summary className="flex min-h-11 cursor-pointer items-center justify-between px-4 text-sm font-medium text-slate-800">
            Plan
            <ChevronDown className="size-5 text-slate-500 transition-transform group-open:rotate-180" />
          </summary>
          <div className="border-t border-slate-200 p-4">
            <Markdown content={note.plan} />
          </div>
        </details>
      )}

      {pullDetail && <PullReview pull={pullDetail} />}

      {/* While a pull request is open, its own actions are the ones to use. */}
      {!pullOpen && status !== "review" && status !== "done" && (
        <div className="space-y-3">
          <ActionMessage message={action.message} />
          <p className="text-sm text-slate-700">{NOTE_STATUS_HINT[status]}</p>
          {status === "new" && primary("plan", "Write the plan", <FileText />)}
          {status === "plan_ready" && (
            <>
              {primary("build", "Build this plan", <Hammer />)}
              <ChangesForm
                action={action}
                success="Sent. You'll get an alert when the plan is updated."
              />
            </>
          )}
          {waiting && (
            <VisitLink url={note.sessionUrl}>Watch progress</VisitLink>
          )}
          {waiting && note.canRestart && (
            <ConfirmButton
              variant="caution"
              busy={action.busy}
              icon={<RotateCcw />}
              label="Start it again"
              confirmLabel="Start again"
              detail="Use this if it looks stuck. It starts over from the beginning."
              // A note sent to build before plans were required gets one first.
              onConfirm={() =>
                start(status === "planning" || !note.plan ? "plan" : "build")
              }
            />
          )}
          <div className="border-t border-slate-200 pt-3">
            <ConfirmButton
              variant="destructive"
              busy={action.busy}
              icon={<CircleX />}
              label="Close this note"
              confirmLabel="Close note"
              detail={
                waiting
                  ? "Closing doesn't stop Claude, so what it's working on may still arrive. You can reopen the note on GitHub."
                  : "This drops the note without doing it. You can reopen it on GitHub."
              }
              onConfirm={() =>
                void action.run({ action: "close" }, "Note closed.")
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
