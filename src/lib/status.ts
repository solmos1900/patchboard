import type { BugIssue, IssueStatus } from "./types";

export function deriveIssueStatus(issue: {
  state: "open" | "closed";
  approved: boolean;
  hasOpenFixPr: boolean;
  needsFollowUp: boolean;
}): IssueStatus {
  if (issue.state === "closed") return "closed";
  if (issue.hasOpenFixPr) return "has_fix_pr";
  if (issue.approved) return "approved";
  if (issue.needsFollowUp) return "needs_follow_up";
  return "needs_review";
}

export function withDerivedStatus<T extends BugIssue>(issue: T): T {
  return {
    ...issue,
    status: deriveIssueStatus(issue),
  };
}
