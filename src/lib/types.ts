import { APPS, OWNER } from "../config";

export const SEVERITIES = ["critical", "high", "medium", "low"] as const;
export type Severity = (typeof SEVERITIES)[number];

export const ISSUE_STATUSES = [
  "needs_review",
  "needs_follow_up",
  "approved",
  "has_fix_pr",
  "closed",
] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export const SETUP_FILTERS = ["all", "needs_setup", "code_only"] as const;
export type SetupFilter = (typeof SETUP_FILTERS)[number];

export type SetupChecklistItem = {
  text: string;
  checked: boolean;
};

export const REPOS = APPS.map((name) => ({
  owner: OWNER,
  name,
  fullName: `${OWNER}/${name}`,
}));

export type RepoConfig = (typeof REPOS)[number];
export type RepoFullName = RepoConfig["fullName"];

/** Owner login used to detect outside-contributor / fork PRs. */
export const REPO_OWNER_LOGIN = OWNER.toLowerCase();

export type LinkedPullRequest = {
  number: number;
  title: string;
  url: string;
  state: "open" | "closed";
  draft?: boolean;
  merged?: boolean;
};

export type BugIssue = {
  id: string;
  number: number;
  title: string;
  url: string;
  htmlUrl: string;
  state: "open" | "closed";
  repo: RepoFullName;
  repoName: string;
  severity: Severity;
  labels: string[];
  approved: boolean;
  needsFollowUp: boolean;
  revised: boolean;
  needsSetup: boolean;
  setupChecklist: SetupChecklistItem[];
  latestComment: string | null;
  latestCommentUrl: string | null;
  linkedPullRequests: LinkedPullRequest[];
  hasOpenFixPr: boolean;
  status: IssueStatus;
  /** Plain-English next step for you. */
  nextStep: string;
  whyNeedsFixing: string;
  whatCouldHappen: string;
  technicalMarkdown: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
};

export type IssueCounts = {
  total: number;
  bySeverity: Record<Severity, number>;
  byRepo: Record<string, number>;
  byStatus: Record<IssueStatus, number>;
};

export type IssueFilters = {
  repo?: string;
  severity?: Severity | "all";
  status?: IssueStatus | "all";
  setup?: SetupFilter;
};

export const SORT_ORDERS = [
  "severity",
  "newest",
  "oldest",
  "updated",
] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

/** Why a PR needs you (plain English, shown as badges). */
export const WAITING_REASON_IDS = [
  "merge_by_hand",
  "feature_decision",
  "awaiting_setup",
  "outside_contributor",
  "draft",
  "ready_for_review",
  "merge_conflict",
  "approve_bugs_first",
] as const;
export type WaitingReasonId = (typeof WAITING_REASON_IDS)[number];

export type WaitingReason = {
  id: WaitingReasonId;
  label: string;
};

export type CheckStatus =
  | "passing"
  | "failing"
  | "pending"
  | "unknown"
  | "unavailable";

export type MergeableState =
  | "mergeable"
  | "conflict"
  | "unstable"
  | "unknown";

export type LinkedBugSummary = {
  number: number;
  title: string;
  htmlUrl: string;
  /** Dashboard issue id when the bug is in our scan set. */
  issueId: string | null;
  severity: Severity | null;
  approved: boolean;
  needsSetup: boolean;
  state: "open" | "closed";
  /** True when you should approve this bug before relying on the PR. */
  approveFirst: boolean;
  setupChecklist: SetupChecklistItem[];
};

export type PrActivity = {
  kind: "commit" | "comment";
  summary: string;
  at: string;
  url: string | null;
};

export type ReviewPullRequest = {
  id: string;
  number: number;
  title: string;
  htmlUrl: string;
  repo: RepoFullName;
  repoName: string;
  state: "open" | "closed";
  draft: boolean;
  merged: boolean;
  authorLogin: string;
  authorIsOwner: boolean;
  isFork: boolean;
  labels: string[];
  body: string;
  /** Plain-English summary of what the PR fixes / does. */
  summary: string;
  reasons: WaitingReason[];
  linkedBugs: LinkedBugSummary[];
  checkStatus: CheckStatus;
  mergeableState: MergeableState;
  nextStep: string;
  latestActivity: PrActivity | null;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  mergedAt: string | null;
  /** Highest severity among linked bugs; null if none. */
  maxSeverity: Severity | null;
};

export type PrCounts = {
  open: number;
  waitingOnYou: number;
  byReason: Partial<Record<WaitingReasonId, number>>;
  recentlyDone: number;
};

export type DashboardSummary = {
  bugsWaiting: number;
  bugsNeedsSetup: number;
  bugsBeingRevised: number;
  prsWaiting: number;
  prsAwaitingSetup: number;
  prsDrafts: number;
  prsFeatures: number;
  prsReadyToMerge: number;
  recentlyDone: number;
  refreshedAt: string;
};

export const DASHBOARD_VIEWS = ["notes", "bugs", "pulls"] as const;
export type DashboardView = (typeof DASHBOARD_VIEWS)[number];
