import { severityRank } from "./parse-issue";
import { deriveBugNextStep } from "./parse-pr";
import { deriveIssueStatus } from "./status";
import type {
  BugIssue,
  DashboardSummary,
  PrCounts,
  ReviewPullRequest,
  SortOrder,
  WaitingReasonId,
} from "./types";
import { WAITING_REASON_IDS } from "./types";

/**
 * Attach open PRs onto bug cards when the PR body references the bug
 * (timeline cross-refs can miss brand-new PRs).
 */
export function mergePrLinksIntoIssues(
  issues: BugIssue[],
  openPrs: ReviewPullRequest[],
): BugIssue[] {
  const byIssue = new Map<string, ReviewPullRequest[]>();
  for (const pr of openPrs) {
    for (const bug of pr.linkedBugs) {
      const key = bug.issueId ?? `${pr.repo}#${bug.number}`;
      const list = byIssue.get(key) ?? [];
      list.push(pr);
      byIssue.set(key, list);
      if (!bug.issueId) {
        byIssue.set(`${pr.repo}#${bug.number}`, list);
      }
    }
  }

  return issues.map((issue) => {
    const linked = byIssue.get(issue.id) ?? [];
    if (linked.length === 0) {
      const status = deriveIssueStatus(issue);
      return {
        ...issue,
        status,
        nextStep: deriveBugNextStep(issue),
      };
    }

    const existing = new Map(
      issue.linkedPullRequests.map((pr) => [pr.number, pr]),
    );
    for (const pr of linked) {
      existing.set(pr.number, {
        number: pr.number,
        title: pr.title,
        url: pr.htmlUrl,
        state: "open",
        draft: pr.draft,
        merged: false,
      });
    }
    const linkedPullRequests = Array.from(existing.values());
    const hasOpenFixPr = linkedPullRequests.some((pr) => pr.state === "open");
    const next = {
      ...issue,
      linkedPullRequests,
      hasOpenFixPr,
    };
    return {
      ...next,
      status: deriveIssueStatus(next),
      nextStep: deriveBugNextStep(next),
    };
  });
}

export function sortPullRequests(
  prs: ReviewPullRequest[],
  order: SortOrder = "severity",
): ReviewPullRequest[] {
  const copy = [...prs];
  copy.sort((a, b) => {
    if (order === "severity") {
      const aRank = a.maxSeverity
        ? severityRank(a.maxSeverity)
        : Number.POSITIVE_INFINITY;
      const bRank = b.maxSeverity
        ? severityRank(b.maxSeverity)
        : Number.POSITIVE_INFINITY;
      if (aRank !== bRank) return aRank - bRank;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    }
    if (order === "newest") {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
    if (order === "oldest") {
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    }
    // updated
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
  return copy;
}

export function sortIssuesByOrder(
  issues: BugIssue[],
  order: SortOrder,
): BugIssue[] {
  const copy = [...issues];
  copy.sort((a, b) => {
    if (order === "severity") {
      const sev = severityRank(a.severity) - severityRank(b.severity);
      if (sev !== 0) return sev;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    }
    if (order === "newest") {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
    if (order === "oldest") {
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    }
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
  return copy;
}

export function computePrCounts(
  open: ReviewPullRequest[],
  recent: ReviewPullRequest[],
): PrCounts {
  const byReason: Partial<Record<WaitingReasonId, number>> = {};
  for (const id of WAITING_REASON_IDS) byReason[id] = 0;

  for (const pr of open) {
    for (const reason of pr.reasons) {
      byReason[reason.id] = (byReason[reason.id] ?? 0) + 1;
    }
  }

  return {
    open: open.length,
    waitingOnYou: open.length,
    byReason,
    recentlyDone: recent.length,
  };
}

export function computeDashboardSummary(
  issues: BugIssue[],
  openPrs: ReviewPullRequest[],
  recentPrs: ReviewPullRequest[],
  refreshedAt: string = new Date().toISOString(),
): DashboardSummary {
  const openBugs = issues.filter((i) => i.state === "open");
  return {
    bugsWaiting: openBugs.filter(
      (i) => !i.approved && !i.needsFollowUp && !i.hasOpenFixPr,
    ).length,
    bugsNeedsSetup: openBugs.filter((i) => i.needsSetup).length,
    bugsBeingRevised: openBugs.filter((i) => i.needsFollowUp).length,
    prsWaiting: openPrs.length,
    prsAwaitingSetup: openPrs.filter((pr) =>
      pr.reasons.some((r) => r.id === "awaiting_setup"),
    ).length,
    prsDrafts: openPrs.filter((pr) => pr.draft).length,
    prsFeatures: openPrs.filter((pr) =>
      pr.reasons.some((r) => r.id === "feature_decision"),
    ).length,
    prsReadyToMerge: openPrs.filter(
      (pr) =>
        !pr.draft &&
        pr.checkStatus === "passing" &&
        pr.mergeableState === "mergeable" &&
        !pr.reasons.some((r) =>
          ["awaiting_setup", "approve_bugs_first", "merge_conflict"].includes(
            r.id,
          ),
        ),
    ).length,
    recentlyDone: recentPrs.filter((pr) => pr.merged || pr.state === "closed")
      .length,
    refreshedAt,
  };
}

export function filterPullRequests(
  prs: ReviewPullRequest[],
  filters: { repo?: string; reason?: string },
): ReviewPullRequest[] {
  return prs.filter((pr) => {
    if (filters.repo && filters.repo !== "all" && pr.repoName !== filters.repo) {
      return false;
    }
    if (
      filters.reason &&
      filters.reason !== "all" &&
      !pr.reasons.some((r) => r.id === filters.reason)
    ) {
      return false;
    }
    return true;
  });
}
