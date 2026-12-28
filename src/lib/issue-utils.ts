import { severityRank } from "./parse-issue";
import type {
  BugIssue,
  IssueCounts,
  IssueStatus,
  Severity,
} from "./types";
import { ISSUE_STATUSES, SEVERITIES } from "./types";

export function sortIssues(issues: BugIssue[]): BugIssue[] {
  return [...issues].sort((a, b) => {
    const sev = severityRank(a.severity) - severityRank(b.severity);
    if (sev !== 0) return sev;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

export function computeCounts(issues: BugIssue[]): IssueCounts {
  const bySeverity = Object.fromEntries(
    SEVERITIES.map((s) => [s, 0]),
  ) as Record<Severity, number>;
  const byStatus = Object.fromEntries(
    ISSUE_STATUSES.map((s) => [s, 0]),
  ) as Record<IssueStatus, number>;
  const byRepo: Record<string, number> = {};

  for (const issue of issues) {
    bySeverity[issue.severity] += 1;
    byStatus[issue.status] += 1;
    byRepo[issue.repoName] = (byRepo[issue.repoName] ?? 0) + 1;
  }

  return {
    total: issues.length,
    bySeverity,
    byRepo,
    byStatus,
  };
}

export function filterIssues(
  issues: BugIssue[],
  filters: {
    repo?: string;
    severity?: string;
    status?: string;
    setup?: string;
  },
): BugIssue[] {
  return issues.filter((issue) => {
    if (filters.repo && filters.repo !== "all" && issue.repoName !== filters.repo) {
      return false;
    }
    if (
      filters.severity &&
      filters.severity !== "all" &&
      issue.severity !== filters.severity
    ) {
      return false;
    }
    if (filters.setup === "needs_setup" && !issue.needsSetup) {
      return false;
    }
    if (filters.setup === "code_only" && issue.needsSetup) {
      return false;
    }
    if (filters.status && filters.status !== "all") {
      if (filters.status === "approved") {
        return issue.approved && issue.state !== "closed";
      }
      if (filters.status === "has_fix_pr") {
        return issue.hasOpenFixPr && issue.state !== "closed";
      }
      if (filters.status === "needs_follow_up") {
        return (
          issue.state === "open" &&
          !issue.approved &&
          issue.needsFollowUp
        );
      }
      if (filters.status === "needs_review") {
        return (
          issue.state === "open" &&
          !issue.approved &&
          !issue.hasOpenFixPr &&
          !issue.needsFollowUp
        );
      }
      if (filters.status === "closed") {
        return issue.state === "closed";
      }
      return issue.status === filters.status;
    }
    return true;
  });
}

export function groupBySeverity(
  issues: BugIssue[],
): { severity: Severity; issues: BugIssue[] }[] {
  return SEVERITIES.map((severity) => ({
    severity,
    issues: issues.filter((issue) => issue.severity === severity),
  })).filter((group) => group.issues.length > 0);
}

/** Bug cards rendered per batch; "Show more" adds another batch. */
export const BUG_PAGE_SIZE = 25;

/**
 * Keep the first `limit` issues across groups, in order, dropping groups that
 * end up empty. Rendering every card at once made the page ~2.5 MB on phones.
 */
export function limitGroups<G extends { issues: BugIssue[] }>(
  groups: G[],
  limit: number,
): G[] {
  const out: G[] = [];
  let remaining = limit;
  for (const group of groups) {
    if (remaining <= 0) break;
    const issues = group.issues.slice(0, remaining);
    remaining -= issues.length;
    out.push({ ...group, issues });
  }
  return out;
}
