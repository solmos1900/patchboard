import "server-only";

import type {
  BugIssue,
  CheckStatus,
  LinkedBugSummary,
  MergeableState,
  PrActivity,
  RepoConfig,
  ReviewPullRequest,
} from "./types";
import { REPO_OWNER_LOGIN, REPOS } from "./types";
import { fetchIssueBrief, ghFetch, ghGraphQL, labelNames } from "./github";
import {
  derivePrNextStep,
  deriveWaitingReasons,
  extractPrSummary,
  extractReferencedIssueNumbers,
  maxSeverityOf,
  prRepoKey,
} from "./parse-pr";
import {
  extractSetupChecklist,
  severityFromLabels,
} from "./parse-issue";
import { isWithinDays } from "./dates";

const SETUP_LABEL = "needs-setup";
const APPROVE_LABEL = "fix-approved";
const RECENT_DAYS = 14;

type GhLabel = { name: string };
type GhUser = { login: string };
type GhPullListItem = {
  number: number;
  title: string;
  html_url: string;
  state: "open" | "closed";
  draft: boolean;
  merged_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
  body: string | null;
  user: GhUser | null;
  labels: GhLabel[];
  head: {
    sha: string;
    repo: { full_name: string; fork: boolean } | null;
  };
  mergeable: boolean | null;
  mergeable_state?: string;
};

type GqlStatusState =
  | "ERROR"
  | "EXPECTED"
  | "FAILURE"
  | "PENDING"
  | "SUCCESS"
  | null;

type GqlPullNode = {
  number: number;
  title: string;
  url: string;
  body: string | null;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  mergedAt: string | null;
  isDraft: boolean;
  mergeable: "MERGEABLE" | "CONFLICTING" | "UNKNOWN" | null;
  author: { login: string } | null;
  labels: { nodes: Array<{ name: string }> };
  headRefOid: string;
  headRepository: { nameWithOwner: string; isFork: boolean } | null;
  commits: {
    nodes: Array<{
      commit: {
        oid: string;
        // Open-PR query only; the recent query fetches just `oid`.
        messageHeadline?: string;
        committedDate?: string;
        url?: string;
        statusCheckRollup?: { state: GqlStatusState } | null;
      };
    }>;
  };
  /** Only fetched for open PRs (activity is open-only). */
  comments?: {
    nodes: Array<{
      author: { login: string } | null;
      body: string;
      createdAt: string;
      url: string;
    }>;
  };
};

const OPEN_PRS_QUERY = `
query($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    pullRequests(first: 40, states: OPEN, orderBy: { field: UPDATED_AT, direction: DESC }) {
      nodes {
        number
        title
        url
        body
        createdAt
        updatedAt
        closedAt
        mergedAt
        isDraft
        mergeable
        author { login }
        labels(first: 20) { nodes { name } }
        headRefOid
        headRepository { nameWithOwner isFork }
        commits(last: 1) {
          nodes {
            commit {
              oid
              messageHeadline
              committedDate
              url
              statusCheckRollup { state }
            }
          }
        }
        comments(last: 5) {
          nodes { author { login } body createdAt url }
        }
      }
    }
  }
}
`;

const RECENT_PRS_QUERY = `
query($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    pullRequests(
      first: 25
      states: [MERGED, CLOSED]
      orderBy: { field: UPDATED_AT, direction: DESC }
    ) {
      nodes {
        number
        title
        url
        body
        createdAt
        updatedAt
        closedAt
        mergedAt
        isDraft
        mergeable
        author { login }
        labels(first: 20) { nodes { name } }
        headRefOid
        headRepository { nameWithOwner isFork }
        # Closed PRs show no checks or activity — skip the costly rollup,
        # commit details, and comments.
        commits(last: 1) { nodes { commit { oid } } }
      }
    }
  }
}
`;

function rollupToCheckStatus(state: GqlStatusState): CheckStatus {
  switch (state) {
    case "SUCCESS":
      return "passing";
    case "FAILURE":
    case "ERROR":
      return "failing";
    case "PENDING":
    case "EXPECTED":
      return "pending";
    default:
      return "unknown";
  }
}

/**
 * Check status without the Checks REST permission (fine-grained PATs cannot
 * grant Checks — GitHub Apps only). Prefer GraphQL statusCheckRollup, then
 * combined Commit Statuses, then Actions runs for the head SHA.
 */
function checkStatusFromCombined(combined: {
  state: "success" | "pending" | "failure" | "error";
  total_count: number;
} | null | undefined): CheckStatus | null {
  if (!combined) return null;
  if (combined.state === "failure" || combined.state === "error") return "failing";
  if (combined.state === "pending") return "pending";
  if (combined.state === "success" && (combined.total_count ?? 0) > 0) {
    return "passing";
  }
  return null;
}

function checkStatusFromActions(
  list: Array<{ status: string; conclusion: string | null }>,
): CheckStatus {
  if (list.length === 0) return "unavailable";
  if (
    list.some(
      (run) =>
        run.status === "completed" &&
        run.conclusion != null &&
        ["failure", "timed_out", "startup_failure"].includes(run.conclusion),
    )
  ) {
    return "failing";
  }
  if (list.some((run) => run.status !== "completed")) return "pending";
  if (
    list.every(
      (run) =>
        run.status === "completed" &&
        (run.conclusion === "success" ||
          run.conclusion === "skipped" ||
          run.conclusion === "neutral"),
    )
  ) {
    return "passing";
  }
  return "unknown";
}

type WorkflowRun = {
  head_sha: string;
  status: string;
  conclusion: string | null;
};

/**
 * One Actions call per repo, started alongside the PR GraphQL query, so open
 * PRs whose rollup is unreadable (fine-grained PATs can't read checks) don't
 * each wait on their own status round trip after GraphQL returns.
 */
async function fetchRecentRunsBySha(
  repo: RepoConfig,
): Promise<Map<string, WorkflowRun[]>> {
  const bySha = new Map<string, WorkflowRun[]>();
  const data = await ghFetch<{ workflow_runs: WorkflowRun[] }>(
    `/repos/${repo.owner}/${repo.name}/actions/runs?per_page=100`,
    { optional: true },
  ).catch(() => null);
  for (const run of data?.workflow_runs ?? []) {
    const list = bySha.get(run.head_sha) ?? [];
    list.push(run);
    bySha.set(run.head_sha, list);
  }
  return bySha;
}

export async function fetchCheckStatusFallback(
  repo: { owner: string; name: string },
  sha: string,
): Promise<CheckStatus> {
  // Run status + Actions in parallel (matches GraphQL's single-shot rollup cost better).
  const [combinedResult, runsResult] = await Promise.all([
    ghFetch<{
      state: "success" | "pending" | "failure" | "error";
      statuses: unknown[];
      total_count: number;
    }>(`/repos/${repo.owner}/${repo.name}/commits/${sha}/status`, {
      optional: true,
    }).catch(() => null),
    ghFetch<{
      workflow_runs: Array<{
        status: string;
        conclusion: string | null;
      }>;
    }>(
      `/repos/${repo.owner}/${repo.name}/actions/runs?head_sha=${encodeURIComponent(sha)}&per_page=20`,
      { optional: true },
    ).catch(() => null),
  ]);

  const fromCombined = checkStatusFromCombined(combinedResult);
  if (fromCombined) return fromCombined;
  return checkStatusFromActions(runsResult?.workflow_runs ?? []);
}

function toMergeableStateFromGql(
  mergeable: GqlPullNode["mergeable"],
): MergeableState {
  if (mergeable === "CONFLICTING") return "conflict";
  if (mergeable === "MERGEABLE") return "mergeable";
  return "unknown";
}

function toMergeableStateFromRest(pull: GhPullListItem): MergeableState {
  if (pull.mergeable === false || pull.mergeable_state === "dirty") {
    return "conflict";
  }
  if (pull.mergeable_state === "unstable") return "unstable";
  if (pull.mergeable === true || pull.mergeable_state === "clean") {
    return "mergeable";
  }
  return "unknown";
}

function activityFromGql(node: GqlPullNode): PrActivity | null {
  const commit = node.commits.nodes[0]?.commit;
  const humanComments = (node.comments?.nodes ?? []).filter(
    (c) =>
      c.author?.login &&
      !["vercel", "github-actions[bot]", "cursor[bot]"].includes(
        c.author.login,
      ) &&
      !c.author.login.endsWith("[bot]"),
  );
  const lastComment = humanComments[humanComments.length - 1] ?? null;
  const commitAt = commit?.committedDate ?? null;
  const commentAt = lastComment?.createdAt ?? null;

  if (commitAt && (!commentAt || commitAt >= commentAt)) {
    return {
      kind: "commit",
      summary: commit?.messageHeadline || "New commit",
      at: commitAt,
      url: commit?.url ?? null,
    };
  }
  if (lastComment && commentAt) {
    const summary = lastComment.body.trim().split("\n")[0] ?? "New comment";
    return {
      kind: "comment",
      summary:
        summary.length > 140 ? `${summary.slice(0, 137).trim()}…` : summary,
      at: commentAt,
      url: lastComment.url,
    };
  }
  return null;
}

function bugSummaryFromIssue(
  repo: RepoConfig,
  issue: BugIssue,
): LinkedBugSummary {
  return {
    number: issue.number,
    title: issue.title,
    htmlUrl: issue.htmlUrl,
    issueId: issue.id,
    severity: issue.severity,
    approved: issue.approved,
    needsSetup: issue.needsSetup,
    state: issue.state,
    approveFirst: issue.state === "open" && !issue.approved,
    setupChecklist: issue.setupChecklist,
  };
}

async function resolveLinkedBugs(
  repo: RepoConfig,
  issueNumbers: number[],
  knownIssues: Map<string, BugIssue>,
  options: { resolveUnknownBugs: boolean } = { resolveUnknownBugs: true },
): Promise<LinkedBugSummary[]> {
  const results = await Promise.all(
    issueNumbers.map(async (number) => {
      const key = `${repo.fullName}#${number}`;
      const known = knownIssues.get(key);
      if (known) return bugSummaryFromIssue(repo, known);
      if (!options.resolveUnknownBugs) return null;

      const brief = await fetchIssueBrief(repo.owner, repo.name, number);
      if (!brief) return null;
      const labels = brief.labels;
      return {
        number: brief.number,
        title: brief.title,
        htmlUrl: brief.htmlUrl,
        issueId: null,
        severity: severityFromLabels(labels),
        approved: labels.includes(APPROVE_LABEL),
        needsSetup: labels.includes(SETUP_LABEL),
        state: brief.state,
        approveFirst: brief.state === "open" && !labels.includes(APPROVE_LABEL),
        setupChecklist: extractSetupChecklist(brief.body),
      } satisfies LinkedBugSummary;
    }),
  );
  return results.filter((r): r is LinkedBugSummary => r != null);
}

async function fetchLatestActivityRest(
  repo: RepoConfig,
  number: number,
): Promise<PrActivity | null> {
  try {
    const [commits, comments] = await Promise.all([
      ghFetch<
        Array<{
          commit: {
            message: string;
            author: { date: string } | null;
            committer: { date: string } | null;
          };
          html_url: string;
        }>
      >(
        `/repos/${repo.owner}/${repo.name}/pulls/${number}/commits?per_page=100`,
        { optional: true },
      ),
      ghFetch<
        Array<{
          body: string;
          html_url: string;
          created_at: string;
          user: GhUser | null;
        }>
      >(
        `/repos/${repo.owner}/${repo.name}/issues/${number}/comments?per_page=100`,
        { optional: true },
      ),
    ]);
    const lastCommit = commits?.length ? commits[commits.length - 1] : null;
    const humanComments = (comments ?? []).filter(
      (c) =>
        c.user?.login &&
        !["vercel", "github-actions[bot]", "cursor[bot]"].includes(
          c.user.login,
        ) &&
        !c.user.login.endsWith("[bot]"),
    );
    const lastComment = humanComments.length
      ? humanComments[humanComments.length - 1]
      : null;
    const commitAt =
      lastCommit?.commit.committer?.date ??
      lastCommit?.commit.author?.date ??
      null;
    const commentAt = lastComment?.created_at ?? null;
    if (commitAt && (!commentAt || commitAt >= commentAt) && lastCommit) {
      return {
        kind: "commit",
        summary:
          lastCommit.commit.message.split("\n")[0]?.trim() || "New commit",
        at: commitAt,
        url: lastCommit.html_url,
      };
    }
    if (lastComment && commentAt) {
      const summary = lastComment.body.trim().split("\n")[0] ?? "New comment";
      return {
        kind: "comment",
        summary:
          summary.length > 140 ? `${summary.slice(0, 137).trim()}…` : summary,
        at: commentAt,
        url: lastComment.html_url,
      };
    }
  } catch {
    return null;
  }
  return null;
}

async function fromGqlPull(
  repo: RepoConfig,
  node: GqlPullNode,
  knownIssues: Map<string, BugIssue>,
  options: { resolveUnknownBugs: boolean } = { resolveUnknownBugs: true },
  runsBySha: Map<string, WorkflowRun[]> = new Map(),
): Promise<ReviewPullRequest> {
  const labels = node.labels.nodes.map((l) => l.name);
  const authorLogin = node.author?.login ?? "unknown";
  const authorIsOwner = authorLogin.toLowerCase() === REPO_OWNER_LOGIN;
  const headFull = node.headRepository?.nameWithOwner ?? "";
  const isFork =
    Boolean(node.headRepository?.isFork) ||
    (headFull !== "" && headFull.toLowerCase() !== repo.fullName.toLowerCase());

  const issueNumbers = extractReferencedIssueNumbers(node.title, node.body);
  // Recently merged/closed cards only need known dashboard bugs — skip extra
  // issue fetches that dominated PR-phase time when many PRs closed lately.
  const mergeableState = toMergeableStateFromGql(node.mergeable);
  const rollup = node.commits.nodes[0]?.commit?.statusCheckRollup?.state ?? null;

  const merged = Boolean(node.mergedAt);
  const state: "open" | "closed" =
    !merged && !node.closedAt ? "open" : "closed";

  async function resolveCheckStatus(): Promise<CheckStatus> {
    if (state !== "open") return "unknown";
    const fromRollup = rollupToCheckStatus(rollup);
    if (fromRollup !== "unknown") return fromRollup;
    const sha = node.commits.nodes[0]?.commit?.oid || node.headRefOid;
    const runs = runsBySha.get(sha);
    if (runs?.length) return checkStatusFromActions(runs);
    // Head commit older than the prefetched runs page: per-PR lookup.
    return fetchCheckStatusFallback(repo, sha);
  }

  // Linked-bug lookups and check status are independent — run together.
  const [linkedBugs, checkStatus] = await Promise.all([
    resolveLinkedBugs(repo, issueNumbers, knownIssues, options),
    resolveCheckStatus(),
  ]);

  const reasons = deriveWaitingReasons({
    repoName: repo.name,
    draft: node.isDraft,
    isFork,
    authorIsOwner,
    labels,
    title: node.title,
    mergeableState,
    linkedBugs,
  });

  return {
    id: prRepoKey(repo.fullName, node.number),
    number: node.number,
    title: node.title,
    htmlUrl: node.url,
    repo: repo.fullName,
    repoName: repo.name,
    state,
    draft: node.isDraft,
    merged,
    authorLogin,
    authorIsOwner,
    isFork,
    labels,
    // Parsed into summary/linkedBugs above; the UI never reads the raw body.
    body: "",
    summary: extractPrSummary(node.title, node.body),
    reasons,
    linkedBugs,
    checkStatus,
    mergeableState,
    nextStep: derivePrNextStep({
      state,
      merged,
      draft: node.isDraft,
      reasons,
      linkedBugs,
      checkStatus,
      mergeableState,
      mergedAt: node.mergedAt,
      closedAt: node.closedAt,
    }),
    latestActivity: state === "open" ? activityFromGql(node) : null,
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
    closedAt: node.closedAt,
    mergedAt: node.mergedAt,
    maxSeverity: maxSeverityOf(linkedBugs),
  };
}

/**
 * REST fallback when GraphQL is unavailable for a repo.
 * Matches the GraphQL path: closed/recent PRs skip mergeable detail fetches,
 * check status, activity, and unknown-issue lookups.
 */
async function fromRestPull(
  repo: RepoConfig,
  pull: GhPullListItem,
  knownIssues: Map<string, BugIssue>,
  options: { resolveUnknownBugs: boolean } = { resolveUnknownBugs: true },
): Promise<ReviewPullRequest> {
  const mergedEarly = Boolean(pull.merged_at);
  const stateEarly: "open" | "closed" =
    pull.state === "open" && !mergedEarly ? "open" : "closed";

  // Detail call is only needed for open PRs (mergeable is null on list items).
  let detail = pull;
  if (
    stateEarly === "open" &&
    (pull.mergeable === null || pull.mergeable === undefined)
  ) {
    try {
      detail = await ghFetch<GhPullListItem>(
        `/repos/${repo.owner}/${repo.name}/pulls/${pull.number}`,
      );
    } catch {
      detail = pull;
    }
  }

  const labels = labelNames(detail.labels);
  const authorLogin = detail.user?.login ?? "unknown";
  const authorIsOwner = authorLogin.toLowerCase() === REPO_OWNER_LOGIN;
  const headFull = detail.head.repo?.full_name ?? "";
  const isFork =
    Boolean(detail.head.repo?.fork) ||
    (headFull !== "" && headFull.toLowerCase() !== repo.fullName.toLowerCase());

  const issueNumbers = extractReferencedIssueNumbers(detail.title, detail.body);
  const mergeableState = toMergeableStateFromRest(detail);
  const merged = Boolean(detail.merged_at);
  const state: "open" | "closed" =
    detail.state === "open" && !merged ? "open" : "closed";

  const linkedBugsPromise = resolveLinkedBugs(
    repo,
    issueNumbers,
    knownIssues,
    options,
  );

  let checkStatus: CheckStatus = "unknown";
  let latestActivity: PrActivity | null = null;
  let linkedBugs: LinkedBugSummary[];

  if (state === "open") {
    // Independent open-PR enrichment in parallel (not a serial chain).
    const [bugs, status, activity] = await Promise.all([
      linkedBugsPromise,
      fetchCheckStatusFallback(repo, detail.head.sha),
      fetchLatestActivityRest(repo, detail.number),
    ]);
    linkedBugs = bugs;
    checkStatus = status;
    latestActivity = activity;
  } else {
    linkedBugs = await linkedBugsPromise;
  }

  const reasons = deriveWaitingReasons({
    repoName: repo.name,
    draft: detail.draft,
    isFork,
    authorIsOwner,
    labels,
    title: detail.title,
    mergeableState,
    linkedBugs,
  });

  return {
    id: prRepoKey(repo.fullName, detail.number),
    number: detail.number,
    title: detail.title,
    htmlUrl: detail.html_url,
    repo: repo.fullName,
    repoName: repo.name,
    state,
    draft: detail.draft,
    merged,
    authorLogin,
    authorIsOwner,
    isFork,
    labels,
    // Parsed into summary/linkedBugs above; the UI never reads the raw body.
    body: "",
    summary: extractPrSummary(detail.title, detail.body),
    reasons,
    linkedBugs,
    checkStatus,
    mergeableState,
    nextStep: derivePrNextStep({
      state,
      merged,
      draft: detail.draft,
      reasons,
      linkedBugs,
      checkStatus,
      mergeableState,
      mergedAt: detail.merged_at,
      closedAt: detail.closed_at,
    }),
    latestActivity,
    createdAt: detail.created_at,
    updatedAt: detail.updated_at,
    closedAt: detail.closed_at,
    mergedAt: detail.merged_at,
    maxSeverity: maxSeverityOf(linkedBugs),
  };
}

async function fetchGqlPullNodes(
  repo: RepoConfig,
): Promise<{ open: GqlPullNode[]; recent: GqlPullNode[] } | null> {
  try {
    const [openData, recentData] = await Promise.all([
      ghGraphQL<{
        repository: { pullRequests: { nodes: GqlPullNode[] } } | null;
      }>(OPEN_PRS_QUERY, { owner: repo.owner, name: repo.name }),
      ghGraphQL<{
        repository: { pullRequests: { nodes: GqlPullNode[] } } | null;
      }>(RECENT_PRS_QUERY, { owner: repo.owner, name: repo.name }),
    ]);

    if (!openData.repository || !recentData.repository) return null;

    return {
      open: openData.repository.pullRequests.nodes,
      recent: recentData.repository.pullRequests.nodes
        .filter((node) =>
          isWithinDays(node.mergedAt ?? node.closedAt, RECENT_DAYS),
        )
        .slice(0, 20),
    };
  } catch (error) {
    console.warn(
      `[bug-review] GraphQL pulls failed for ${repo.fullName}, falling back to REST:`,
      error instanceof Error ? error.message : error,
      `(Likely cause: fine-grained GITHUB_TOKEN is missing this repo, or lacks Pull requests: Read. REST works but is slower.)`,
    );
    return null;
  }
}

async function listRepoPullsGraphQL(
  repo: RepoConfig,
  knownIssues: Map<string, BugIssue>,
  prefetched?: { open: GqlPullNode[]; recent: GqlPullNode[] } | null,
  runsBySha?: Map<string, WorkflowRun[]>,
): Promise<{ open: ReviewPullRequest[]; recent: ReviewPullRequest[] } | null> {
  const nodes = prefetched ?? (await fetchGqlPullNodes(repo));
  if (!nodes) return null;

  const [open, recent] = await Promise.all([
    Promise.all(
      nodes.open.map((node) =>
        fromGqlPull(
          repo,
          node,
          knownIssues,
          { resolveUnknownBugs: true },
          runsBySha,
        ),
      ),
    ),
    Promise.all(
      nodes.recent.map((node) =>
        fromGqlPull(repo, node, knownIssues, { resolveUnknownBugs: false }),
      ),
    ),
  ]);

  return { open, recent };
}

async function listRepoPullsRest(
  repo: RepoConfig,
  knownIssues: Map<string, BugIssue>,
): Promise<{ open: ReviewPullRequest[]; recent: ReviewPullRequest[] }> {
  let openPulls: GhPullListItem[] = [];
  let closedPulls: GhPullListItem[] = [];

  try {
    [openPulls, closedPulls] = await Promise.all([
      ghFetch<GhPullListItem[]>(
        `/repos/${repo.owner}/${repo.name}/pulls?state=open&sort=updated&direction=desc&per_page=50`,
      ),
      ghFetch<GhPullListItem[]>(
        `/repos/${repo.owner}/${repo.name}/pulls?state=closed&sort=updated&direction=desc&per_page=40`,
      ),
    ]);
  } catch (error) {
    console.warn(
      `[bug-review] Skipping pulls for ${repo.fullName}:`,
      error instanceof Error ? error.message : error,
    );
    return { open: [], recent: [] };
  }

  const recentClosed = (closedPulls ?? []).filter((pull) => {
    const stamp = pull.merged_at ?? pull.closed_at;
    return isWithinDays(stamp, RECENT_DAYS);
  });

  // Match GraphQL: open PRs may resolve unknown linked bugs; recent/closed do not.
  const [open, recent] = await Promise.all([
    Promise.all(
      (openPulls ?? []).map((pull) =>
        fromRestPull(repo, pull, knownIssues, { resolveUnknownBugs: true }),
      ),
    ),
    Promise.all(
      recentClosed.map((pull) =>
        fromRestPull(repo, pull, knownIssues, { resolveUnknownBugs: false }),
      ),
    ),
  ]);

  return { open, recent };
}

export type PullRequestBundle = {
  open: ReviewPullRequest[];
  recent: ReviewPullRequest[];
};

/**
 * Accepts issues or a Promise so PR GraphQL can start while issues are still
 * loading — overlaps the two network phases on cold load.
 */
export async function fetchAllPullRequests(
  issues: BugIssue[] | Promise<BugIssue[]>,
): Promise<PullRequestBundle> {
  const knownIssuesPromise = Promise.resolve(issues).then(
    (list) => new Map(list.map((issue) => [issue.id, issue])),
  );

  // Start GraphQL for every repo immediately (don't wait on issues).
  const nodeFetches = REPOS.map(async (repo) => {
    const started = Date.now();
    // Actions runs load alongside GraphQL for check status (see fetchRecentRunsBySha).
    const [nodes, runsBySha] = await Promise.all([
      fetchGqlPullNodes(repo),
      fetchRecentRunsBySha(repo),
    ]);
    return { repo, nodes, runsBySha, gqlMs: Date.now() - started };
  });

  const [knownIssues, fetched] = await Promise.all([
    knownIssuesPromise,
    Promise.all(nodeFetches),
  ]);

  const batches = await Promise.all(
    fetched.map(async ({ repo, nodes, runsBySha, gqlMs }) => {
      const started = Date.now();
      if (nodes) {
        const result = await listRepoPullsGraphQL(
          repo,
          knownIssues,
          nodes,
          runsBySha,
        );
        console.info(
          `[bug-review] pulls ${repo.fullName} via=graphql gql=${gqlMs}ms map=${Date.now() - started}ms open=${result?.open.length ?? 0} recent=${result?.recent.length ?? 0}`,
        );
        return result;
      }
      const result = await listRepoPullsRest(repo, knownIssues);
      console.info(
        `[bug-review] pulls ${repo.fullName} via=rest gqlFail=${gqlMs}ms rest=${Date.now() - started}ms open=${result.open.length} recent=${result.recent.length}`,
      );
      return result;
    }),
  );

  return {
    open: batches.flatMap((b) => b?.open ?? []),
    recent: batches.flatMap((b) => b?.recent ?? []),
  };
}

export { RECENT_DAYS };
