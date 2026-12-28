import { fetchAllBugIssues } from "./github";
import { getMockIssues } from "./mock-data";
import { sortIssues } from "./issue-utils";
import type { BugIssue } from "./types";

export function isMockDataEnabled(): boolean {
  return (
    process.env.USE_MOCK_DATA === "1" || process.env.USE_MOCK_DATA === "true"
  );
}

/** Uncached issue load (prefer {@link loadDashboardCached} for the page). */
export async function loadIssues(): Promise<BugIssue[]> {
  const issues = isMockDataEnabled()
    ? getMockIssues()
    : await fetchAllBugIssues();
  return sortIssues(issues);
}

export {
  computeCounts,
  filterIssues,
  groupBySeverity,
  sortIssues,
} from "./issue-utils";
