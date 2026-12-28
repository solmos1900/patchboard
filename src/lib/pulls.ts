import { fetchAllPullRequests } from "./github-prs";
import { isMockDataEnabled } from "./issues";
import { getMockPullRequests } from "./mock-data";
import { mergePrLinksIntoIssues, sortPullRequests } from "./pr-utils";
import type { BugIssue, ReviewPullRequest } from "./types";

export type LoadedPulls = {
  open: ReviewPullRequest[];
  recent: ReviewPullRequest[];
};

export async function loadPullRequests(
  issues: BugIssue[],
): Promise<LoadedPulls> {
  const bundle = isMockDataEnabled()
    ? getMockPullRequests(issues)
    : await fetchAllPullRequests(issues);

  return {
    open: sortPullRequests(bundle.open, "severity"),
    recent: sortPullRequests(bundle.recent, "updated"),
  };
}

export function withCrossLinkedIssues(
  issues: BugIssue[],
  openPrs: ReviewPullRequest[],
): BugIssue[] {
  return mergePrLinksIntoIssues(issues, openPrs);
}
