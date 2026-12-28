"use client";

import { useState, useTransition } from "react";
import {
  Check,
  ChevronDown,
  ExternalLink,
  GitPullRequest,
  MessageSquareText,
  Minimize2,
  RotateCcw,
  Undo2,
} from "lucide-react";
import { pullPath } from "@/lib/note-status";
import type { BugIssue } from "@/lib/types";
import { deriveIssueStatus } from "@/lib/status";
import {
  SEVERITY_LABEL,
  STATUS_LABEL,
  needsSetupBadgeClass,
  revisedBadgeClass,
  severityBadgeClass,
  statusBadgeClass,
} from "@/lib/labels";
import { formatShortDate } from "@/lib/dates";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Markdown } from "@/components/markdown";
import { RelativeTime } from "@/components/relative-time";
import { cn } from "@/lib/utils";

type NotifyStatus = "skipped" | "ok" | "failed";

type Props = {
  issue: BugIssue;
  selected: boolean;
  onSelectChange: (id: string, selected: boolean) => void;
  onIssueUpdate: (issue: BugIssue) => void;
  onOptimisticApprove: (id: string, approved: boolean) => void;
  onToast?: (message: string, tone: "success" | "error" | "neutral") => void;
  /** Highlight this card (e.g. jumped here from a PR). */
  highlighted?: boolean;
  onOpenPulls?: () => void;
  /** Card-level minimize (not the technical-details accordion). */
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
};

async function postJson(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    issue?: BugIssue;
    notify?: NotifyStatus;
    reviseNotify?: NotifyStatus;
    markedFollowUp?: boolean;
    latestComment?: string;
    latestCommentUrl?: string;
  };
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

export function IssueCard({
  issue,
  selected,
  onSelectChange,
  onIssueUpdate,
  onOptimisticApprove,
  onToast,
  highlighted,
  onOpenPulls,
  collapsed = false,
  onToggleCollapsed,
}: Props) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [commentOpen, setCommentOpen] = useState(false);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const apiBase = `/api/issues/${issue.repo.split("/")[0]}/${issue.repoName}/${issue.number}`;
  const canApprove = issue.state === "open" && !issue.approved;
  const canUnapprove = issue.state === "open" && issue.approved;
  const canClearFollowUp =
    issue.state === "open" && !issue.approved && issue.needsFollowUp;
  const cardExpanded = !collapsed;

  function flash(message: string) {
    setSuccess(message);
    setTimeout(() => setSuccess(null), 2500);
  }

  function handleApprove() {
    setError(null);
    onOptimisticApprove(issue.id, true);
    startTransition(async () => {
      try {
        const data = await postJson(`${apiBase}/approve`);
        if (data.issue) onIssueUpdate(data.issue);
        if (data.notify === "ok") {
          onToast?.("Fix Bot notified", "success");
          flash("Fix Bot notified");
        } else if (data.notify === "failed") {
          onToast?.("notify failed", "error");
          flash("notify failed");
        } else {
          flash("Approved");
        }
      } catch (err) {
        onOptimisticApprove(issue.id, false);
        setError(err instanceof Error ? err.message : "Approve failed");
      }
    });
  }

  function handleUnapprove() {
    setError(null);
    onOptimisticApprove(issue.id, false);
    startTransition(async () => {
      try {
        const data = await postJson(`${apiBase}/unapprove`);
        if (data.issue) onIssueUpdate(data.issue);
        flash("Approval removed");
      } catch (err) {
        onOptimisticApprove(issue.id, true);
        setError(err instanceof Error ? err.message : "Unapprove failed");
      }
    });
  }

  function handleClearFollowUp() {
    setError(null);
    const previous = issue;
    onIssueUpdate({
      ...issue,
      needsFollowUp: false,
      labels: issue.labels.filter((label) => label !== "needs-follow-up"),
      status: deriveIssueStatus({
        ...issue,
        needsFollowUp: false,
      }),
    });
    startTransition(async () => {
      try {
        const data = await postJson(`${apiBase}/clear-follow-up`);
        if (data.issue) onIssueUpdate(data.issue);
        flash("Sent back to Pending");
      } catch (err) {
        onIssueUpdate(previous);
        setError(
          err instanceof Error ? err.message : "Failed to clear follow-up",
        );
      }
    });
  }

  function handleComment() {
    setError(null);
    startTransition(async () => {
      try {
        const data = await postJson(`${apiBase}/comment`, { body: comment });
        const trimmed = comment.trim();
        if (data.issue) {
          onIssueUpdate(data.issue);
        } else if (data.markedFollowUp) {
          const withoutRevised = issue.labels.filter(
            (label) => label !== "revised",
          );
          onIssueUpdate({
            ...issue,
            needsFollowUp: true,
            revised: false,
            latestComment: data.latestComment ?? trimmed,
            latestCommentUrl: data.latestCommentUrl ?? null,
            labels: withoutRevised.includes("needs-follow-up")
              ? withoutRevised
              : [...withoutRevised, "needs-follow-up"],
            status: deriveIssueStatus({
              ...issue,
              needsFollowUp: true,
            }),
          });
        } else if (data.latestComment || trimmed) {
          onIssueUpdate({
            ...issue,
            latestComment: data.latestComment ?? trimmed,
            latestCommentUrl: data.latestCommentUrl ?? issue.latestCommentUrl,
          });
        }
        setComment("");
        setCommentOpen(false);
        if (data.markedFollowUp) {
          if (data.reviseNotify === "ok") {
            onToast?.("Revise assistant notified", "success");
            flash("Comment posted — Being revised");
          } else if (data.reviseNotify === "failed") {
            onToast?.("revise notify failed", "error");
            flash("Comment posted — Being revised (notify failed)");
          } else {
            flash("Comment posted — Being revised");
          }
        } else {
          flash("Comment posted");
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Comment failed");
      }
    });
  }

  const showOwnerComment = issue.needsFollowUp && issue.latestComment;
  const showAssistantComment = issue.revised && issue.latestComment;

  const openPrs = issue.linkedPullRequests.filter((pr) => pr.state === "open");

  return (
    <article
      id={`issue-${issue.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`}
      className={cn(
        "rounded-xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur transition-[box-shadow,opacity] duration-200",
        selected && "ring-2 ring-teal-500/40",
        highlighted && "ring-2 ring-amber-400/70",
        pending && "opacity-90",
        collapsed && "bg-white/80",
      )}
    >
      <div
        className={cn(
          "flex gap-3",
          collapsed ? "items-center px-3 py-2 sm:px-4 sm:py-2.5" : "p-4 sm:p-5",
        )}
      >
        <div className={cn(collapsed ? "shrink-0" : "pt-1")}>
          <Checkbox
            checked={selected}
            onCheckedChange={(value) =>
              onSelectChange(issue.id, value === true)
            }
            aria-label={`Select issue #${issue.number}`}
            disabled={issue.state === "closed" || issue.approved}
          />
        </div>

        <div className="min-w-0 flex-1">
          {collapsed ? (
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1 space-y-0.5">
                <h3 className="truncate text-sm font-semibold leading-snug text-slate-900">
                  <a
                    href={issue.htmlUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline"
                  >
                    #{issue.number} {issue.title}
                  </a>
                </h3>
                <div className="flex min-w-0 items-center gap-1.5 overflow-hidden text-xs text-slate-500">
                  <Badge
                    variant="outline"
                    className={cn(
                      "shrink-0 border px-1.5 py-0 text-[10px] leading-4",
                      severityBadgeClass(issue.severity),
                    )}
                  >
                    {SEVERITY_LABEL[issue.severity]}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={cn(
                      "max-w-[45%] shrink truncate border px-1.5 py-0 text-[10px] leading-4",
                      statusBadgeClass(issue.status),
                    )}
                    title={issue.nextStep}
                  >
                    {STATUS_LABEL[issue.status]}
                  </Badge>
                  {/* Next step on sm+; on narrow phones the status badge covers it. */}
                  <span
                    className="hidden min-w-0 flex-1 truncate text-slate-600 sm:inline"
                    title={issue.nextStep}
                  >
                    {issue.nextStep}
                  </span>
                  <span className="ml-auto shrink-0 whitespace-nowrap tabular-nums text-slate-500">
                    {formatShortDate(issue.updatedAt)}
                  </span>
                </div>
              </div>
              {onToggleCollapsed && (
                <button
                  type="button"
                  aria-expanded={cardExpanded}
                  aria-label={`Expand issue #${issue.number}`}
                  onClick={onToggleCollapsed}
                  className="inline-flex size-8 max-sm:size-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  <ChevronDown className="size-4" />
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    {issue.repoName}
                  </span>
                  <Badge
                    variant="outline"
                    className={cn("border", severityBadgeClass(issue.severity))}
                  >
                    {SEVERITY_LABEL[issue.severity]}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={cn("border", statusBadgeClass(issue.status))}
                  >
                    {STATUS_LABEL[issue.status]}
                  </Badge>
                  {issue.needsSetup && (
                    <Badge
                      variant="outline"
                      className={cn(
                        "border font-semibold",
                        needsSetupBadgeClass(),
                      )}
                    >
                      Needs setup
                    </Badge>
                  )}
                  {issue.revised && !issue.needsFollowUp && (
                    <Badge
                      variant="outline"
                      className={cn("border", revisedBadgeClass())}
                    >
                      Revised
                    </Badge>
                  )}
                  {issue.hasOpenFixPr && (
                    <span className="inline-flex items-center gap-1 text-xs text-teal-700">
                      <GitPullRequest className="size-3.5" />
                      Fix PR open
                    </span>
                  )}
                </div>
                {onToggleCollapsed && (
                  <button
                    type="button"
                    aria-expanded={cardExpanded}
                    aria-label={`Collapse issue #${issue.number}`}
                    onClick={onToggleCollapsed}
                    className="inline-flex size-8 max-sm:size-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  >
                    <Minimize2 className="size-3.5" />
                  </button>
                )}
              </div>

              <div>
                <h3 className="text-base font-semibold leading-snug text-slate-900 sm:text-lg">
                  <a
                    href={issue.htmlUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline"
                  >
                    #{issue.number}{" "}
                    <span className="font-semibold">{issue.title}</span>
                  </a>
                </h3>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                  <RelativeTime value={issue.createdAt} prefix="Opened" />
                  <RelativeTime value={issue.updatedAt} prefix="Updated" />
                  {issue.state === "closed" && issue.closedAt && (
                    <span className="font-medium text-slate-700">
                      Closed {formatShortDate(issue.closedAt)}
                    </span>
                  )}
                </div>
              </div>

              <div
                className={cn(
                  "grid transition-[grid-template-rows] duration-200 ease-out",
                  "grid-rows-[1fr]",
                )}
              >
                <div className="min-h-0 space-y-3 overflow-hidden">
                  <div className="rounded-lg border border-teal-100 bg-teal-50/70 px-3 py-2.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-teal-900/70">
                      Next step
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-teal-950">
                      {issue.nextStep}
                    </p>
                  </div>

                  {openPrs.length > 0 && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Open pull request{openPrs.length === 1 ? "" : "s"}
                      </p>
                      <ul className="space-y-1.5">
                        {openPrs.map((pr) => (
                          <li
                            key={pr.number}
                            className="flex flex-wrap items-center gap-2"
                          >
                            <a
                              href={pullPath(issue.repo, pr.number)}
                              className="inline-flex items-center gap-1 text-sm text-teal-800 hover:underline"
                            >
                              <GitPullRequest className="size-3.5" />
                              #{pr.number} {pr.title}
                              {pr.draft ? " (draft)" : ""}
                            </a>
                          </li>
                        ))}
                      </ul>
                      {onOpenPulls && (
                        <button
                          type="button"
                          onClick={onOpenPulls}
                          className="mt-2 text-xs font-medium text-teal-800 hover:underline"
                        >
                          See full context in Pull requests →
                        </button>
                      )}
                    </div>
                  )}

                  {issue.needsSetup && issue.setupChecklist.length > 0 && (
                    <div className="rounded-lg border border-setup/30 bg-setup/8 p-3 sm:p-4">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-setup-text">
                        Needs your action outside the code
                      </p>
                      <ul className="space-y-2">
                        {issue.setupChecklist.map((item, index) => (
                          <li
                            key={`${index}-${item.text}`}
                            className="flex gap-2.5 text-sm leading-relaxed text-setup-deep"
                          >
                            <span
                              aria-hidden
                              className={cn(
                                "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border text-[10px] font-bold",
                                item.checked
                                  ? "border-setup bg-setup text-white"
                                  : "border-setup/50 bg-white",
                              )}
                            >
                              {item.checked ? "✓" : ""}
                            </span>
                            <span
                              className={cn(
                                item.checked &&
                                  "text-setup-deep/70 line-through",
                              )}
                            >
                              {item.text}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="space-y-2 rounded-lg bg-slate-50/90 p-3 sm:p-4">
                    <p className="text-sm leading-relaxed text-slate-800">
                      <span className="font-semibold text-slate-900">
                        Why this needs fixing:{" "}
                      </span>
                      {issue.whyNeedsFixing}
                    </p>
                    <p className="text-sm leading-relaxed text-slate-800">
                      <span className="font-semibold text-slate-900">
                        What could happen if it&apos;s not fixed:{" "}
                      </span>
                      {issue.whatCouldHappen}
                    </p>
                  </div>

                  {showOwnerComment && (
                    <div className="rounded-lg border border-yellow-200 bg-yellow-50/80 p-3 sm:p-4">
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-yellow-900/70">
                          Your comment
                        </p>
                        {issue.latestCommentUrl && (
                          <a
                            href={issue.latestCommentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-yellow-900/80 hover:underline"
                          >
                            View on GitHub
                            <ExternalLink className="size-3" />
                          </a>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-yellow-950">
                        {issue.latestComment}
                      </p>
                    </div>
                  )}

                  {showAssistantComment && (
                    <div className="rounded-lg border border-blue-200 bg-blue-50/80 p-3 sm:p-4">
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-blue-900/70">
                          Assistant revision note
                        </p>
                        {issue.latestCommentUrl && (
                          <a
                            href={issue.latestCommentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-blue-900/80 hover:underline"
                          >
                            View on GitHub
                            <ExternalLink className="size-3" />
                          </a>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-blue-950">
                        {issue.latestComment}
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDetailsOpen((v) => !v)}
                    >
                      <ChevronDown
                        className={cn(
                          "size-4 transition-transform",
                          detailsOpen && "rotate-180",
                        )}
                      />
                      Technical details
                    </Button>
                    <a
                      href={issue.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonVariants({ variant: "visit", size: "sm" })}
                    >
                      <ExternalLink className="size-3.5" />
                      GitHub
                    </a>
                  </div>

                  {detailsOpen && (
                    <div className="animate-in fade-in slide-in-from-top-1 rounded-lg border border-slate-100 bg-white p-3 duration-200 sm:p-4">
                      <Markdown content={issue.technicalMarkdown} />
                      {issue.linkedPullRequests.length > 0 && (
                        <div className="mt-3 border-t border-slate-100 pt-3">
                          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Linked PRs
                          </p>
                          <ul className="space-y-1">
                            {issue.linkedPullRequests.map((pr) => (
                              <li key={pr.number}>
                                <a
                                  href={pullPath(issue.repo, pr.number)}
                                  className="text-sm text-teal-700 hover:underline"
                                >
                                  #{pr.number} {pr.title} ({pr.state})
                                </a>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {(error || success) && (
                    <p
                      className={cn(
                        "text-sm",
                        error ? "text-red-600" : "text-emerald-700",
                      )}
                      role="status"
                    >
                      {error ?? success}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {canApprove && (
                      <Button
                        size="sm"
                        disabled={pending}
                        onClick={handleApprove}
                      >
                        <Check className="size-4" />
                        Approve
                      </Button>
                    )}
                    {canClearFollowUp && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={handleClearFollowUp}
                      >
                        <RotateCcw className="size-4" />
                        Back to Pending
                      </Button>
                    )}
                    {canUnapprove && (
                      <Button
                        size="sm"
                        variant="caution"
                        disabled={pending}
                        onClick={handleUnapprove}
                      >
                        <Undo2 className="size-4" />
                        Unapprove
                      </Button>
                    )}
                    {issue.state === "open" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => setCommentOpen(true)}
                      >
                        <MessageSquareText className="size-4" />
                        Ask for changes
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <Dialog open={commentOpen} onOpenChange={setCommentOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Ask for changes on #{issue.number}</DialogTitle>
            <DialogDescription>
              {issue.approved
                ? "Posts on the GitHub issue so the fix bot can read clarifications or change requests."
                : "Posts on the GitHub issue and marks it Being revised so the assistant can update the write-up. Does not notify the fix bot."}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="What should change before this is fixed?"
            rows={5}
            className="resize-y"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCommentOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending || !comment.trim()}
              onClick={handleComment}
            >
              Send
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </article>
  );
}
