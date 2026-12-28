import { OWNER_NAME } from "../config";
import type {
  BugIssue,
  LinkedPullRequest,
  RepoConfig,
  Severity,
} from "./types";
import { REPOS } from "./types";
import {
  extractPlainEnglish,
  extractSetupChecklist,
  severityFromLabels,
} from "./parse-issue";
import { deriveBugNextStep } from "./parse-pr";
import { deriveIssueStatus } from "./status";
import { isWithinDays } from "./dates";

const APPROVE_LABEL = "fix-approved";
const FOLLOW_UP_LABEL = "needs-follow-up";
const REVISED_LABEL = "revised";
const SETUP_LABEL = "needs-setup";
/** Closed bugs older than this drop off the dashboard (and out of the fetch). */
const CLOSED_BUG_DAYS = 14;
const PAGE_SIZE = 100;

type GhLabel = { name: string };
type GhIssue = {
  id: number;
  number: number;
  title: string;
  url: string;
  html_url: string;
  state: "open" | "closed";
  body: string | null;
  labels: (GhLabel | string)[];
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  pull_request?: unknown;
};

type GhComment = {
  id: number;
  body: string;
  html_url: string;
  created_at: string;
};

export type PostedComment = {
  id: number;
  body: string;
  htmlUrl: string;
};

export type LatestComment = {
  body: string;
  htmlUrl: string;
};

export function getGithubToken(): string {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    throw new Error(
      "GITHUB_TOKEN is not set. Use USE_MOCK_DATA=1 for local preview, or set a token.",
    );
  }
  return token;
}

export async function ghFetch<T>(
  path: string,
  init?: RequestInit & { optional?: boolean },
): Promise<T> {
  const token = getGithubToken();
  // Dashboard-level unstable_cache owns freshness; never let Next cache these
  // individually with revalidate:0 (that forced a full GitHub fan-out every hit).
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    if (init?.optional && (res.status === 404 || res.status === 403)) {
      return undefined as T;
    }
    const text = await res.text().catch(() => "");
    throw new Error(
      `GitHub API ${res.status} on ${path}: ${text || res.statusText}`,
    );
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function ghGraphQL<T>(
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  const token = getGithubToken();
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    cache: "no-store",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `GitHub GraphQL ${res.status}: ${text || res.statusText}`,
    );
  }

  const json = (await res.json()) as {
    data?: T;
    errors?: Array<{ message: string }>;
  };
  if (json.errors?.length) {
    throw new Error(
      `GitHub GraphQL: ${json.errors.map((e) => e.message).join("; ")}`,
    );
  }
  if (!json.data) {
    throw new Error("GitHub GraphQL returned no data");
  }
  return json.data;
}

/**
 * Follow `page=` until a short page. The old single `per_page=100` call
 * silently dropped the oldest bugs once a repo passed 100 (habit-tracker did).
 */
async function ghFetchAllPages<T>(path: string): Promise<T[]> {
  const all: T[] = [];
  for (let page = 1; ; page++) {
    const sep = path.includes("?") ? "&" : "?";
    const batch = await ghFetch<T[]>(
      `${path}${sep}per_page=${PAGE_SIZE}&page=${page}`,
    );
    all.push(...batch);
    if (batch.length < PAGE_SIZE) return all;
  }
}

export function labelNames(labels: GhIssue["labels"] | GhLabel[]): string[] {
  return labels.map((label) =>
    typeof label === "string" ? label : label.name,
  );
}

async function fetchLatestComment(
  owner: string,
  repo: string,
  issueNumber: number,
): Promise<LatestComment | null> {
  try {
    const comments = await ghFetch<GhComment[]>(
      `/repos/${owner}/${repo}/issues/${issueNumber}/comments?per_page=100`,
    );
    if (!comments.length) return null;
    const latest = comments[comments.length - 1];
    const body = latest.body?.trim() || null;
    if (!body) return null;
    return { body, htmlUrl: latest.html_url };
  } catch {
    return null;
  }
}

function toBugIssue(
  repo: RepoConfig,
  issue: GhIssue,
  linkedPullRequests: LinkedPullRequest[],
  severity: Severity,
  latestComment: LatestComment | null = null,
): BugIssue {
  const labels = labelNames(issue.labels);
  const approved = labels.includes(APPROVE_LABEL);
  const needsFollowUp = labels.includes(FOLLOW_UP_LABEL);
  const revised = labels.includes(REVISED_LABEL);
  const needsSetup = labels.includes(SETUP_LABEL);
  const hasOpenFixPr = linkedPullRequests.some((pr) => pr.state === "open");
  const { whyNeedsFixing, whatCouldHappen, technicalMarkdown } =
    extractPlainEnglish(issue.body);
  const setupChecklist = extractSetupChecklist(issue.body);
  const status = deriveIssueStatus({
    state: issue.state,
    approved,
    hasOpenFixPr,
    needsFollowUp,
  });
  const closedAt = issue.closed_at ?? null;

  return {
    id: `${repo.fullName}#${issue.number}`,
    number: issue.number,
    title: issue.title,
    url: issue.url,
    htmlUrl: issue.html_url,
    state: issue.state,
    repo: repo.fullName,
    repoName: repo.name,
    severity,
    labels,
    approved,
    needsFollowUp,
    revised,
    needsSetup,
    setupChecklist,
    latestComment: latestComment?.body ?? null,
    latestCommentUrl: latestComment?.htmlUrl ?? null,
    linkedPullRequests,
    hasOpenFixPr,
    status,
    nextStep: deriveBugNextStep({
      state: issue.state,
      approved,
      needsFollowUp,
      needsSetup,
      hasOpenFixPr,
      linkedPullRequests,
      closedAt,
    }),
    whyNeedsFixing:
      whyNeedsFixing || "No plain-English summary was found in the issue body.",
    whatCouldHappen:
      whatCouldHappen || "No risk summary was found in the issue body.",
    technicalMarkdown:
      technicalMarkdown || "_No additional technical details._",
    // Raw body is already split into the fields above and the UI never reads
    // it; shipping it doubled the snapshot and page size.
    body: "",
    createdAt: issue.created_at,
    updatedAt: issue.updated_at,
    closedAt,
  };
}

async function listRepoBugIssues(repo: RepoConfig): Promise<BugIssue[]> {
  let issues: GhIssue[];
  try {
    // Open bugs plus recently closed ones only — `state=all` re-downloaded
    // every bug ever filed, and the scan adds ~10 per repo every other day.
    // `since` filters on updated_at (a superset); closed_at is checked below.
    const since = new Date(
      Date.now() - CLOSED_BUG_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();
    const base = `/repos/${repo.owner}/${repo.name}/issues?labels=bug`;
    const [open, closed] = await Promise.all([
      ghFetchAllPages<GhIssue>(`${base}&state=open`),
      ghFetchAllPages<GhIssue>(
        `${base}&state=closed&since=${encodeURIComponent(since)}`,
      ),
    ]);
    issues = [
      ...open,
      ...closed.filter((issue) =>
        isWithinDays(issue.closed_at, CLOSED_BUG_DAYS),
      ),
    ];
  } catch (error) {
    // Missing/private repos (e.g. habit-tracker not provisioned yet) should not
    // blank the whole dashboard.
    console.warn(
      `[bug-review] Skipping issues for ${repo.fullName}:`,
      error instanceof Error ? error.message : error,
    );
    return [];
  }

  const bugs = issues.filter((issue) => !issue.pull_request);

  // Open fix PRs are attached later from PR bodies (mergePrLinksIntoIssues).
  // Skipping per-issue timeline fan-out cuts ~100+ GitHub round trips that
  // previously dominated cold load (~20s sequential → gone).
  const needsCommentBugs = bugs.filter((issue) => {
    const labels = labelNames(issue.labels);
    return (
      severityFromLabels(labels) &&
      (labels.includes(FOLLOW_UP_LABEL) || labels.includes(REVISED_LABEL))
    );
  });

  const latestByNumber = new Map<number, LatestComment | null>();
  await Promise.all(
    needsCommentBugs.map(async (issue) => {
      const latest = await fetchLatestComment(
        repo.owner,
        repo.name,
        issue.number,
      );
      latestByNumber.set(issue.number, latest);
    }),
  );

  const results: BugIssue[] = [];
  for (const issue of bugs) {
    const labels = labelNames(issue.labels);
    const severity = severityFromLabels(labels);
    if (!severity) continue;
    results.push(
      toBugIssue(
        repo,
        issue,
        [],
        severity,
        latestByNumber.get(issue.number) ?? null,
      ),
    );
  }
  return results;
}

export async function fetchAllBugIssues(): Promise<BugIssue[]> {
  const batches = await Promise.all(REPOS.map((repo) => listRepoBugIssues(repo)));
  return batches.flat();
}

/** Lightweight issue fetch for PR ↔ bug linking when the bug isn't in the scan set. */
export async function fetchIssueBrief(
  owner: string,
  repo: string,
  number: number,
): Promise<{
  number: number;
  title: string;
  htmlUrl: string;
  state: "open" | "closed";
  labels: string[];
  body: string | null;
} | null> {
  try {
    const issue = await ghFetch<GhIssue>(
      `/repos/${owner}/${repo}/issues/${number}`,
      { optional: true },
    );
    if (!issue || issue.pull_request) return null;
    return {
      number: issue.number,
      title: issue.title,
      htmlUrl: issue.html_url,
      state: issue.state,
      labels: labelNames(issue.labels),
      body: issue.body,
    };
  } catch {
    return null;
  }
}

async function ensureLabel(
  owner: string,
  repo: string,
  name: string,
  color: string,
  description: string,
): Promise<void> {
  try {
    await ghFetch(`/repos/${owner}/${repo}/labels/${encodeURIComponent(name)}`);
  } catch {
    await ghFetch(`/repos/${owner}/${repo}/labels`, {
      method: "POST",
      body: JSON.stringify({ name, color, description }),
    });
  }
}

async function addLabels(
  owner: string,
  repo: string,
  number: number,
  labels: string[],
): Promise<void> {
  await ghFetch(`/repos/${owner}/${repo}/issues/${number}/labels`, {
    method: "POST",
    body: JSON.stringify({ labels }),
  });
}

async function removeLabel(
  owner: string,
  repo: string,
  number: number,
  label: string,
): Promise<void> {
  try {
    await ghFetch(
      `/repos/${owner}/${repo}/issues/${number}/labels/${encodeURIComponent(label)}`,
      { method: "DELETE" },
    );
  } catch {
    // Label may already be absent.
  }
}

export async function approveIssue(
  owner: string,
  repo: string,
  number: number,
): Promise<void> {
  await ensureLabel(
    owner,
    repo,
    APPROVE_LABEL,
    "0E8A16",
    `${OWNER_NAME} approved this automated bug finding for a fix.`,
  );
  await removeLabel(owner, repo, number, FOLLOW_UP_LABEL);
  await removeLabel(owner, repo, number, REVISED_LABEL);
  await addLabels(owner, repo, number, [APPROVE_LABEL]);
}

export async function unapproveIssue(
  owner: string,
  repo: string,
  number: number,
): Promise<void> {
  await removeLabel(owner, repo, number, APPROVE_LABEL);
}

export async function markNeedsFollowUp(
  owner: string,
  repo: string,
  number: number,
): Promise<void> {
  await ensureLabel(
    owner,
    repo,
    FOLLOW_UP_LABEL,
    "FBCA04",
    "Owner asked for changes; assistant is revising this bug.",
  );
  await removeLabel(owner, repo, number, REVISED_LABEL);
  await addLabels(owner, repo, number, [FOLLOW_UP_LABEL]);
}

export async function clearNeedsFollowUp(
  owner: string,
  repo: string,
  number: number,
): Promise<void> {
  await removeLabel(owner, repo, number, FOLLOW_UP_LABEL);
}

export async function commentOnIssue(
  owner: string,
  repo: string,
  number: number,
  body: string,
): Promise<PostedComment> {
  const created = await ghFetch<GhComment>(
    `/repos/${owner}/${repo}/issues/${number}/comments`,
    {
      method: "POST",
      body: JSON.stringify({ body }),
    },
  );
  return {
    id: created.id,
    body: created.body,
    htmlUrl: created.html_url,
  };
}

/** Returns whether the issue currently has the fix-approved label. */
export async function isIssueApproved(
  owner: string,
  repo: string,
  number: number,
): Promise<boolean> {
  const issue = await ghFetch<GhIssue>(
    `/repos/${owner}/${repo}/issues/${number}`,
  );
  return labelNames(issue.labels).includes(APPROVE_LABEL);
}

export function parseIssueId(id: string): {
  owner: string;
  repo: string;
  number: number;
} | null {
  const match = id.match(/^([^/]+)\/([^#]+)#(\d+)$/);
  if (!match) return null;
  return {
    owner: match[1],
    repo: match[2],
    number: Number(match[3]),
  };
}

export { APPROVE_LABEL, FOLLOW_UP_LABEL, REVISED_LABEL, SETUP_LABEL };
