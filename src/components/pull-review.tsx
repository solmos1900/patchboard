"use client";

import { ChevronDown, CircleX, GitMerge } from "lucide-react";
import {
  ActionMessage,
  ChangesForm,
  ConfirmButton,
  useItemAction,
  VisitLink,
} from "@/components/item-actions";
import { Markdown } from "@/components/markdown";
import { Badge } from "@/components/ui/badge";
import { CHECK_STATUS_LABEL, checkStatusBadgeClass } from "@/lib/labels";
import type { PullDetail, PullFile } from "@/lib/notes-github";
import { cn } from "@/lib/utils";

function Diff({ file }: { file: PullFile }) {
  return (
    <details className="border-t border-slate-200 first:border-t-0">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 py-2 text-sm">
        <span className="min-w-0 flex-1 font-mono text-xs break-all text-slate-800">
          {file.filename}
        </span>
        <span className="shrink-0 text-xs text-emerald-700 tabular-nums">
          +{file.additions}
        </span>
        <span className="shrink-0 text-xs text-red-700 tabular-nums">
          −{file.deletions}
        </span>
      </summary>
      {file.patch ? (
        <pre className="overflow-x-auto border-t border-slate-200 bg-slate-50 py-2 font-mono text-xs leading-5">
          <code className="block w-max min-w-full">
            {file.patch.split("\n").map((line, i) => (
              <span
                key={i}
                className={cn(
                  "block px-3",
                  line.startsWith("+") && "bg-emerald-100 text-emerald-950",
                  line.startsWith("-") && "bg-red-100 text-red-950",
                  line.startsWith("@@") && "text-slate-500",
                )}
              >
                {line || " "}
              </span>
            ))}
          </code>
        </pre>
      ) : (
        <p className="px-3 pb-3 text-sm text-slate-500">
          No text preview for this file.
        </p>
      )}
    </details>
  );
}

/** Says plainly what merging now would mean. */
function mergeDetail(pull: PullDetail): string {
  if (pull.awaitingChanges) {
    return "The changes you asked for aren't in yet. Merging now adds it to the app without them.";
  }
  switch (pull.checks) {
    case "passing":
      return "Checks passed. This adds the change to the app.";
    case "failing":
      return "Checks are failing, so this could break the app.";
    case "pending":
      return "Checks are still running, so problems may not have shown up yet.";
    default:
      return "There are no check results for this, so make sure you've looked it over.";
  }
}

export function PullReview({ pull }: { pull: PullDetail }) {
  const action = useItemAction(`/api/pulls/${pull.repo}/${pull.number}`);
  const open = pull.state === "open";
  const canMerge = !pull.draft && !pull.conflicts;
  const risky = pull.checks !== "passing" || pull.awaitingChanges;

  return (
    <section className="space-y-4">
      <div className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">{pull.title}</h2>
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <span>Pull request #{pull.number}</span>
          {pull.merged && <Badge variant="outline">Merged</Badge>}
          {!open && !pull.merged && (
            <Badge variant="outline">Closed without merging</Badge>
          )}
          {open && (
            <Badge
              variant="outline"
              className={cn("border", checkStatusBadgeClass(pull.checks))}
            >
              {CHECK_STATUS_LABEL[pull.checks]}
            </Badge>
          )}
          {open && pull.draft && <Badge variant="outline">Draft</Badge>}
        </div>
        {open && pull.awaitingChanges && (
          <p className="text-sm text-slate-700">
            Your changes are being made. You&apos;ll get an alert when
            they&apos;re pushed.
          </p>
        )}
        {open && pull.conflicts && (
          <p className="text-sm text-red-700">
            This conflicts with newer work, so it can&apos;t merge yet.
            {pull.byOwner && " Ask for changes to have it fixed."}
          </p>
        )}
      </div>

      {pull.body && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <Markdown content={pull.body} />
        </div>
      )}

      <details className="group rounded-xl border border-slate-300 bg-white">
        <summary className="flex min-h-11 cursor-pointer items-center justify-between px-4 text-sm font-medium text-slate-800">
          <span>
            Code changes ({pull.changedFiles}{" "}
            {pull.changedFiles === 1 ? "file" : "files"})
          </span>
          <ChevronDown className="size-5 text-slate-500 transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t border-slate-200">
          {pull.files.map((file) => (
            <Diff key={file.filename} file={file} />
          ))}
          {pull.changedFiles > pull.files.length && (
            <p className="border-t px-3 py-2 text-sm text-slate-500">
              Showing the first {pull.files.length} files.
            </p>
          )}
        </div>
      </details>

      <div className="space-y-3">
        <ActionMessage message={action.message} />
        {open && (
          <>
            {pull.awaitingChanges && (
              <VisitLink url={pull.sessionUrl}>Watch progress</VisitLink>
            )}
            <VisitLink url={pull.previewUrl}>Try the preview</VisitLink>
            {canMerge && (
              <ConfirmButton
                // Merging early skips the changes you asked for.
                variant={pull.awaitingChanges ? "caution" : "default"}
                busy={action.busy}
                icon={<GitMerge />}
                label={
                  pull.awaitingChanges ? "Merge without the changes" : "Merge"
                }
                confirmLabel={risky ? "Merge anyway" : "Merge now"}
                detail={mergeDetail(pull)}
                onConfirm={() =>
                  void action.run(
                    { action: "merge", sha: pull.headSha },
                    "Merged.",
                  )
                }
              />
            )}
            {pull.byOwner && (
              <ChangesForm
                action={action}
                success="Sent. You'll get an alert when it's updated."
              />
            )}
            <div className="border-t border-slate-200 pt-3">
              <ConfirmButton
                variant="destructive"
                busy={action.busy}
                icon={<CircleX />}
                label="Close without merging"
                confirmLabel="Close it"
                detail="This change won't be added to the app. You can reopen it on GitHub."
                onConfirm={() =>
                  void action.run({ action: "close" }, "Pull request closed.")
                }
              />
            </div>
          </>
        )}
      </div>
    </section>
  );
}
