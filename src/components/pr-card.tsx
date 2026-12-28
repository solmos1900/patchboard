"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  GitPullRequest,
  LoaderCircle,
  Minimize2,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { pullPath } from "@/lib/note-status";
import type { ReviewPullRequest } from "@/lib/types";
import {
  CHECK_STATUS_LABEL,
  MERGEABLE_LABEL,
  SEVERITY_LABEL,
  checkStatusBadgeClass,
  mergeableBadgeClass,
  needsSetupBadgeClass,
  severityBadgeClass,
  waitingReasonBadgeClass,
} from "@/lib/labels";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { RelativeTime } from "@/components/relative-time";
import { formatShortDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

type Props = {
  pr: ReviewPullRequest;
  /** Jump to a linked bug in the Bugs tab (and optionally scroll/approve). */
  onOpenBug?: (issueId: string) => void;
  compact?: boolean;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
};

function CheckIcon({ status }: { status: ReviewPullRequest["checkStatus"] }) {
  if (status === "passing") {
    return <CheckCircle2 className="size-3.5 text-emerald-700" />;
  }
  if (status === "failing") {
    return <XCircle className="size-3.5 text-red-700" />;
  }
  if (status === "pending") {
    return <LoaderCircle className="size-3.5 animate-spin text-amber-700" />;
  }
  return <AlertTriangle className="size-3.5 text-slate-500" />;
}

export function PrCard({
  pr,
  onOpenBug,
  compact,
  collapsed = false,
  onToggleCollapsed,
}: Props) {
  const doneLabel = pr.merged
    ? `Merged ${formatShortDate(pr.mergedAt)}`
    : pr.state === "closed"
      ? `Closed ${formatShortDate(pr.closedAt)}`
      : null;
  const cardExpanded = !collapsed;
  const statusOrStep = doneLabel ?? pr.nextStep;

  return (
    <article
      className={cn(
        "rounded-xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur transition-[box-shadow,opacity] duration-200",
        pr.merged && "opacity-90",
        (compact || collapsed) && "bg-white/70",
      )}
    >
      {collapsed ? (
        <div className="flex items-center gap-2 px-3 py-2.5 sm:px-4">
          <div className="min-w-0 flex-1 space-y-0.5">
            <h3 className="truncate text-sm font-semibold leading-snug text-slate-900">
              <a
                href={pullPath(pr.repo, pr.number)}
                className="inline-flex max-w-full items-center gap-1 hover:underline"
              >
                <GitPullRequest className="size-3.5 shrink-0 text-teal-700" />
                <span className="truncate">
                  #{pr.number} {pr.title}
                </span>
              </a>
            </h3>
            <div className="flex min-w-0 items-center gap-1.5 overflow-hidden text-xs text-slate-500">
              {pr.maxSeverity ? (
                <Badge
                  variant="outline"
                  className={cn(
                    "shrink-0 border px-1.5 py-0 text-[10px] leading-4",
                    severityBadgeClass(pr.maxSeverity),
                  )}
                >
                  {SEVERITY_LABEL[pr.maxSeverity]}
                </Badge>
              ) : pr.reasons[0] ? (
                <Badge
                  variant="outline"
                  className={cn(
                    "shrink-0 border px-1.5 py-0 text-[10px] leading-4",
                    waitingReasonBadgeClass(pr.reasons[0].id),
                  )}
                >
                  {pr.reasons[0].label}
                </Badge>
              ) : null}
              <span
                className="hidden min-w-0 flex-1 truncate text-slate-600 sm:inline"
                title={statusOrStep}
              >
                {statusOrStep}
              </span>
              <span className="ml-auto shrink-0 whitespace-nowrap tabular-nums text-slate-500">
                {formatShortDate(pr.updatedAt)}
              </span>
            </div>
          </div>
          {onToggleCollapsed && (
            <button
              type="button"
              aria-expanded={cardExpanded}
              aria-label={`Expand pull request #${pr.number}`}
              onClick={onToggleCollapsed}
              className="inline-flex size-8 max-sm:size-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <ChevronDown className="size-4" />
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
                {pr.repoName}
              </span>
              {pr.reasons.map((reason) => (
                <Badge
                  key={reason.id}
                  variant="outline"
                  className={cn("border", waitingReasonBadgeClass(reason.id))}
                >
                  {reason.label}
                </Badge>
              ))}
              {pr.maxSeverity && (
                <Badge
                  variant="outline"
                  className={cn("border", severityBadgeClass(pr.maxSeverity))}
                >
                  {SEVERITY_LABEL[pr.maxSeverity]} bug
                </Badge>
              )}
            </div>
            {onToggleCollapsed && (
              <button
                type="button"
                aria-expanded={cardExpanded}
                aria-label={`Collapse pull request #${pr.number}`}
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
                href={pullPath(pr.repo, pr.number)}
                className="inline-flex items-start gap-1.5 hover:underline"
              >
                <GitPullRequest className="mt-1 size-4 shrink-0 text-teal-700" />
                <span>
                  #{pr.number} {pr.title}
                </span>
              </a>
            </h3>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <RelativeTime value={pr.createdAt} prefix="Opened" />
              <RelativeTime value={pr.updatedAt} prefix="Updated" />
              {doneLabel && (
                <span className="font-medium text-slate-700">{doneLabel}</span>
              )}
              <span>by {pr.authorLogin}</span>
            </div>
          </div>

          <div className="rounded-lg border border-teal-100 bg-teal-50/70 px-3 py-2.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-teal-900/70">
              Next step
            </p>
            <p className="mt-0.5 text-sm font-medium text-teal-950">
              {pr.nextStep}
            </p>
          </div>

          {!compact && (
            <p className="text-sm leading-relaxed text-slate-800">{pr.summary}</p>
          )}

          {pr.state === "open" && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className={cn(
                  "inline-flex items-center gap-1 border",
                  checkStatusBadgeClass(pr.checkStatus),
                )}
              >
                <CheckIcon status={pr.checkStatus} />
                {CHECK_STATUS_LABEL[pr.checkStatus]}
              </Badge>
              <Badge
                variant="outline"
                className={cn("border", mergeableBadgeClass(pr.mergeableState))}
              >
                {MERGEABLE_LABEL[pr.mergeableState]}
              </Badge>
            </div>
          )}

          {pr.linkedBugs.length > 0 && (
            <div className="space-y-2 rounded-lg bg-slate-50/90 p-3 sm:p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Linked bugs
              </p>
              <ul className="space-y-2">
                {pr.linkedBugs.map((bug) => (
                  <li
                    key={bug.number}
                    className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <a
                          href={bug.htmlUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-medium text-slate-900 hover:underline"
                        >
                          #{bug.number} {bug.title}
                        </a>
                        {bug.severity && (
                          <Badge
                            variant="outline"
                            className={cn(
                              "border text-[10px]",
                              severityBadgeClass(bug.severity),
                            )}
                          >
                            {SEVERITY_LABEL[bug.severity]}
                          </Badge>
                        )}
                        {bug.needsSetup && (
                          <Badge
                            variant="outline"
                            className={cn(
                              "border text-[10px] font-semibold",
                              needsSetupBadgeClass(),
                            )}
                          >
                            Needs setup
                          </Badge>
                        )}
                        {bug.approveFirst && (
                          <Badge
                            variant="outline"
                            className="border border-amber-200 bg-amber-50 text-[10px] text-amber-900"
                          >
                            Approve first
                          </Badge>
                        )}
                      </div>
                      {bug.needsSetup && bug.setupChecklist.length > 0 && (
                        <ul className="space-y-1 pl-0.5">
                          {bug.setupChecklist.slice(0, 3).map((item, index) => (
                            <li
                              key={`${index}-${item.text}`}
                              className="text-xs text-setup-deep"
                            >
                              {item.checked ? "✓" : "○"} {item.text}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    {bug.issueId && onOpenBug && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="shrink-0"
                        onClick={() => onOpenBug(bug.issueId!)}
                      >
                        {bug.approveFirst ? "Review & approve" : "View bug"}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {pr.latestActivity && (
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-slate-500">
              <span className="font-medium text-slate-600">
                Latest {pr.latestActivity.kind}:
              </span>
              <span className="min-w-0 truncate text-slate-700">
                {pr.latestActivity.summary}
              </span>
              <RelativeTime value={pr.latestActivity.at} />
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-0.5">
            <Link
              href={pullPath(pr.repo, pr.number)}
              className={cn(
                buttonVariants({
                  variant: pr.state === "open" ? "default" : "outline",
                  size: "tap",
                }),
                "flex-1 sm:flex-none",
              )}
            >
              {pr.state === "open" ? "Review" : "View"}
            </Link>
            <a
              href={pr.htmlUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "visit", size: "tap" })}
            >
              <ExternalLink className="size-3.5" />
              GitHub
            </a>
          </div>
        </div>
      )}
    </article>
  );
}
