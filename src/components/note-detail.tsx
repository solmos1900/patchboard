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
import { StartButtons } from "@/components/start-buttons";
import { Button } from "@/components/ui/button";
import { useReadNotes } from "@/hooks/use-read-notes";
import { noteKey } from "@/lib/note-read";
import type { GreenlightMode } from "@/lib/greenlight";
import { NOTE_STATUS_HINT, planLabel } from "@/lib/note-status";
import type { NoteDetail } from "@/lib/notes-github";

const Fold = ({
  title,
  open,
  children,
}: {
  title: string;
  open: boolean;
  children: ReactNode;
}) => (
  <details
    open={open}
    className="group rounded-xl border border-slate-300 bg-white"
  >
    <summary className="flex min-h-11 cursor-pointer items-center justify-between px-4 text-sm font-medium text-slate-800">
      {title}
      <ChevronDown className="size-5 text-slate-500 transition-transform group-open:rotate-180" />
    </summary>
    <div className="space-y-4 border-t border-slate-200 p-4">{children}</div>
  </details>
);

export function NoteDetailView({ note }: { note: NoteDetail }) {
  const action = useItemAction(`/api/notes/${note.repo}/${note.number}`);
  const { status, pullDetail } = note;
  const pullOpen = pullDetail?.state === "open";
  const restart: Partial<Record<typeof status, GreenlightMode>> = {
    exploring: "explore",
    planning: "plan",
    building: "build",
  };
  const redo = pullOpen ? undefined : restart[status];
  const reviewing = status === "idea_ready";

  const { open } = useReadNotes();
  const key = noteKey(note.repo, note.number);
  useEffect(() => {
    if (note.result) open(key, note.result);
  }, [open, key, note.result]);

  const started = {
    explore: "Thinking it through. You'll get an alert when the review is ready.",
    plan: "Planning started. You'll get an alert when it's ready.",
    build: "Build started. You'll get an alert when it's ready to review.",
  };
  const start = (mode: GreenlightMode) =>
    void action.run({ action: mode }, started[mode]);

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

      {note.idea && (
        <Fold title="Review" open={reviewing || status === "exploring"}>
          <Markdown content={note.idea.text} />
          {note.idea.drawings.map((path, i) => (
            <a
              key={path}
              href={`/api/drawings/${path}`}
              target="_blank"
              className="block"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/drawings/${path}`}
                alt={`How it could look, drawing ${i + 1}`}
                className="mx-auto w-full max-w-sm rounded-lg border"
              />
            </a>
          ))}
        </Fold>
      )}

      {note.plan && (
        <Fold title="Plan" open={status === "plan_ready"}>
          <Markdown content={note.plan} />
        </Fold>
      )}

      {pullDetail && <PullReview pull={pullDetail} />}

      {/* While a pull request is open, its own actions are the ones to use. */}
      {!pullOpen && status !== "review" && status !== "done" && (
        <div className="space-y-3">
          <ActionMessage message={action.message} />
          <p className="text-sm text-slate-700">{NOTE_STATUS_HINT[status]}</p>
          {status === "new" && (
            <StartButtons type={note.type} busy={action.busy} onStart={start} />
          )}
          {reviewing && (
            <>
              <Button
                size="touch"
                disabled={action.busy}
                onClick={() => start("plan")}
              >
                <FileText />
                {planLabel(note.idea?.verdict ?? null)}
              </Button>
              <ChangesForm
                action={action}
                label="Reply or push back"
                prompt="What do you think?"
                success="Sent. You'll get an alert when the new review is ready."
              />
            </>
          )}
          {status === "plan_ready" && (
            <>
              <Button
                size="touch"
                disabled={action.busy}
                onClick={() => start("build")}
              >
                <Hammer />
                Build this plan
              </Button>
              <ChangesForm
                action={action}
                success="Sent. You'll get an alert when the plan is updated."
              />
            </>
          )}
          {redo && <VisitLink url={note.sessionUrl}>Watch progress</VisitLink>}
          {redo && note.canRestart && (
            <ConfirmButton
              variant="caution"
              busy={action.busy}
              icon={<RotateCcw />}
              label="Start it again"
              confirmLabel="Start again"
              detail="Use this if it looks stuck. It starts over from the beginning."
              onConfirm={() => start(redo)}
            />
          )}
          <div className="border-t border-slate-200 pt-3">
            <ConfirmButton
              variant="destructive"
              busy={action.busy}
              icon={<CircleX />}
              label={reviewing ? "Drop this idea" : "Close this note"}
              confirmLabel={reviewing ? "Drop idea" : "Close note"}
              detail={
                redo
                  ? "Closing doesn't stop Claude, so what it's working on may still arrive. You can reopen the note on GitHub."
                  : "This drops the note without doing it. You can reopen it on GitHub."
              }
              onConfirm={() =>
                void action.run(
                  { action: "close" },
                  reviewing ? "Idea dropped." : "Note closed.",
                )
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
