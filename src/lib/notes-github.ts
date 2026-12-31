import "server-only";

import { randomUUID } from "node:crypto";
import { commentOnIssue, ghFetch } from "./github";
import { fetchCheckStatusFallback } from "./github-prs";
import {
  FEEDBACK_MARKER,
  canRestart,
  PLAN_MARKER,
  IDEA_MARKER,
  PR_MARKER,
  REVISED_MARKER,
  canRun,
  closesIssue,
  deriveNoteStatus,
  hasPlan,
  parseIdea,
  resultId,
  startedSince,
  lastMark,
  latestSession,
  sessionComment,
  readable,
  splitNoteBody,
  type NoteStatus,
  type Verdict,
} from "./note-status";
import {
  ASSET_BRANCH,
  ASSET_REPO,
  NOTE_LABEL,
  NOTE_REPOS,
  buildIssue,
  findNoteRepo,
  noteHeading,
  screenshotPath,
  type NoteType,
  type NoteInput,
} from "./notes";
import { MODE_LABEL, type GreenlightMode } from "./greenlight";
import { UserError } from "./task";
import { REPO_OWNER_LOGIN, type CheckStatus } from "./types";

export type NotePull = {
  number: number;
  state: "open" | "closed";
  merged: boolean;
};

export type Note = {
  repo: string;
  repoName: string;
  number: number;
  title: string;
  type: NoteType | null;
  /** Names the finished result waiting for you, if any. */
  result: string | null;
  htmlUrl: string;
  status: NoteStatus;
  pull: NotePull | null;
  updatedAt: string;
};

export type PullFile = {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  patch: string | null;
};

export type PullDetail = {
  repo: string;
  repoName: string;
  number: number;
  title: string;
  htmlUrl: string;
  body: string;
  state: "open" | "closed";
  merged: boolean;
  draft: boolean;
  byOwner: boolean;
  headSha: string;
  conflicts: boolean;
  checks: CheckStatus;
  awaitingChanges: boolean;
  previewUrl: string | null;
  sessionUrl: string | null;
  changedFiles: number;
  files: PullFile[];
};

export type NoteDetail = Note & {
  text: string;
  screenshots: string[];
  plan: string | null;
  /** The newest feature review. */
  idea: { text: string; verdict: Verdict | null; drawings: string[] } | null;
  sessionUrl: string | null;
  canRestart: boolean;
  pullDetail: PullDetail | null;
};

type Repo = { owner: string; name: string; fullName: string };
type GhUser = { login: string } | null;
type GhNote = {
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  state: "open" | "closed";
  updated_at: string;
  labels: { name: string }[];
  user: GhUser;
  pull_request?: unknown;
};
type GhPull = {
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  state: "open" | "closed";
  draft: boolean;
  merged_at: string | null;
  closed_at?: string | null;
  mergeable?: boolean | null;
  changed_files?: number;
  head: { sha: string };
  user: GhUser;
};
type GhComment = {
  id: number;
  body: string;
  user: GhUser;
  created_at: string;
};

const DONE_DAYS = 14;
const byOwner = (user: GhUser) =>
  user?.login.toLowerCase() === REPO_OWNER_LOGIN;

/** Resolve route params to a known repo and number, or null. */
export function parseRef(owner: string, repo: string, number: string) {
  const found = findNoteRepo(`${owner}/${repo}`);
  return found && /^\d{1,9}$/.test(number)
    ? { repo: found as Repo, number: Number(number) }
    : null;
}

const fetchComments = async (repo: Repo, number: number) =>
  (
    await ghFetch<GhComment[]>(
      `/repos/${repo.fullName}/issues/${number}/comments?per_page=100`,
    )
  ).map((c) => ({
    id: c.id,
    body: c.body ?? "",
    byOwner: byOwner(c.user),
    user: c.user,
    createdAt: c.created_at,
  }));

/** Recent Patchboard pull requests, newest activity first. */
async function fetchNotePulls(repo: Repo): Promise<GhPull[]> {
  const pulls = await ghFetch<GhPull[]>(
    `/repos/${repo.fullName}/pulls?state=all&sort=updated&direction=desc&per_page=50`,
  );
  return pulls.filter((p) => byOwner(p.user) && p.body?.includes(PR_MARKER));
}

/** The furthest step you have started. */
const stageOf = (labels: string[]): GreenlightMode | null =>
  (["build", "plan", "explore"] as const).find((mode) =>
    labels.includes(MODE_LABEL[mode]),
  ) ?? null;

async function toNote(
  repo: Repo,
  issue: GhNote,
  pulls: GhPull[],
): Promise<{ note: Note; comments: Awaited<ReturnType<typeof fetchComments>> }> {
  const labels = issue.labels.map((l) => l.name);
  const stage = stageOf(labels);
  const linked = pulls.filter((p) => closesIssue(p.body) === issue.number);
  const pull = linked.find((p) => p.state === "open") ?? linked[0] ?? null;
  const closed = issue.state === "closed";

  // Only ask for comments when they can change the answer.
  const open = pull?.state === "open";
  const [comments, prComments] = await Promise.all([
    !closed && stage ? fetchComments(repo, issue.number) : [],
    !closed && open ? fetchComments(repo, pull.number) : [],
  ]);
  const status = deriveNoteStatus({
    closed,
    stage,
    pr: pull && {
      state: pull.state,
      merged: pull.merged_at !== null,
      draft: pull.draft,
      awaitingChanges: lastMark(prComments, REVISED_MARKER) === "feedback",
      retried:
        pull.state === "closed" &&
        startedSince(comments, pull.closed_at ?? null),
    },
    planMark: lastMark(comments, PLAN_MARKER),
    ideaMark: lastMark(comments, IDEA_MARKER),
  });
  const note: Note = {
    repo: repo.fullName,
    repoName: repo.name,
    number: issue.number,
    ...noteHeading(issue.title, issue.body),
    result: resultId({
      status,
      comments,
      prComments,
      pull: pull?.number ?? null,
    }),
    htmlUrl: issue.html_url,
    status,
    pull: pull && {
      number: pull.number,
      state: pull.state,
      merged: pull.merged_at !== null,
    },
    updatedAt: issue.updated_at,
  };
  return { note, comments };
}

export async function listNotes(): Promise<{ notes: Note[]; failed: string[] }> {
  const failed: string[] = [];
  const since = new Date(Date.now() - DONE_DAYS * 86_400_000).toISOString();
  const batches = await Promise.all(
    NOTE_REPOS.map(async (repo) => {
      try {
        // creator= keeps outsiders' issues on public repos out.
        const base = `/repos/${repo.fullName}/issues?labels=${NOTE_LABEL}&creator=${REPO_OWNER_LOGIN}&per_page=100`;
        const [open, closed, pulls] = await Promise.all([
          ghFetch<GhNote[]>(`${base}&state=open`),
          ghFetch<GhNote[]>(`${base}&state=closed&since=${since}`),
          fetchNotePulls(repo),
        ]);
        return await Promise.all(
          [...open, ...closed]
            .filter((issue) => !issue.pull_request)
            .map(async (issue) => {
              return (await toNote(repo, issue, pulls)).note;
            }),
        );
      } catch (error) {
        console.warn(
          `[patchboard] skipping notes for ${repo.fullName}:`,
          error instanceof Error ? error.message : error,
        );
        failed.push(repo.name);
        return [];
      }
    }),
  );
  return {
    notes: batches
      .flat()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    failed,
  };
}

export async function getPull(repo: Repo, number: number): Promise<PullDetail> {
  const base = `/repos/${repo.fullName}/pulls/${number}`;
  const [pull, files, comments] = await Promise.all([
    ghFetch<GhPull>(base),
    ghFetch<(PullFile & { patch?: string })[]>(`${base}/files?per_page=100`),
    fetchComments(repo, number),
  ]);
  const vercel = comments
    .filter((c) => c.user?.login === "vercel[bot]")
    .map((c) => c.body.match(/\[Preview\]\((https:\/\/[\w.-]+\.vercel\.app)\/?\)/)?.[1])
    .find(Boolean);
  return {
    repo: repo.fullName,
    repoName: repo.name,
    number,
    title: pull.title,
    htmlUrl: pull.html_url,
    body: readable(pull.body),
    state: pull.state,
    merged: pull.merged_at !== null,
    draft: pull.draft,
    byOwner: byOwner(pull.user),
    headSha: pull.head.sha,
    conflicts: pull.mergeable === false,
    checks:
      pull.state === "open"
        ? await fetchCheckStatusFallback(repo, pull.head.sha)
        : "unknown",
    awaitingChanges: lastMark(comments, REVISED_MARKER) === "feedback",
    previewUrl: vercel ?? null,
    sessionUrl: latestSession(comments),
    changedFiles: pull.changed_files ?? files.length,
    files: files.map((f) => ({
      filename: f.filename,
      status: f.status,
      additions: f.additions,
      deletions: f.deletions,
      patch: f.patch ?? null,
    })),
  };
}

const isOwnNote = (issue: GhNote) =>
  byOwner(issue.user) &&
  !issue.pull_request &&
  issue.labels.some((l) => l.name === NOTE_LABEL);

/** Null when the issue is not one of your notes. */
export async function getNote(
  repo: Repo,
  number: number,
): Promise<NoteDetail | null> {
  const [issue, pulls] = await Promise.all([
    ghFetch<GhNote>(`/repos/${repo.fullName}/issues/${number}`),
    fetchNotePulls(repo),
  ]);
  if (!isOwnNote(issue)) return null;
  const { note, comments: loaded } = await toNote(repo, issue, pulls);
  const [comments, pullDetail] = await Promise.all([
    loaded.length ? loaded : fetchComments(repo, number),
    note.pull ? getPull(repo, note.pull.number) : null,
  ]);
  const plan = comments.findLast(
    (c) => c.byOwner && c.body.includes(PLAN_MARKER),
  );
  // A plan may quote the review tag, so it never counts as a review.
  const review = comments.findLast(
    (c) =>
      c.byOwner && c.body.includes(IDEA_MARKER) && !c.body.includes(PLAN_MARKER),
  );
  const sessionUrl = latestSession(comments);
  return {
    ...note,
    ...splitNoteBody(issue.body),
    plan: plan ? readable(plan.body) : null,
    idea: review
      ? { text: readable(review.body), ...parseIdea(review.body) }
      : null,
    sessionUrl,
    canRestart: canRestart({ ...note, sessionUrl }, Date.now()),
    pullDetail,
  };
}

/** Returns what decides which actions the note allows. */
export async function requireOwnNote(repo: Repo, number: number) {
  const issue = await ghFetch<GhNote>(
    `/repos/${repo.fullName}/issues/${number}`,
  );
  if (!isOwnNote(issue)) throw new UserError("That isn't your note.", 403);
  return {
    type: noteHeading(issue.title, issue.body).type,
    stage: stageOf(issue.labels.map((l) => l.name)),
  };
}

/** A feature is reviewed, then planned, then built. */
export async function requireAllowed(
  repo: Repo,
  number: number,
  mode: GreenlightMode,
  { type, stage }: { type: NoteType | null; stage: GreenlightMode | null },
) {
  if (type !== "feature" || mode === "explore" || stage === mode) return;
  const comments = await fetchComments(repo, number);
  const has = {
    stage,
    plan: hasPlan(comments),
    idea: comments.some((c) => c.byOwner && c.body.includes(IDEA_MARKER)),
  };
  if (!canRun(mode, type, has)) {
    throw new UserError(
      has.idea ? "Write the plan first." : "Think it through first.",
      409,
    );
  }
}

export async function requireOwnPull(repo: Repo, number: number) {
  const pull = await ghFetch<GhPull>(`/repos/${repo.fullName}/pulls/${number}`);
  if (!byOwner(pull.user)) {
    throw new UserError("Someone else opened this pull request.", 403);
  }
}

export async function sendFeedback(repo: Repo, number: number, text: string) {
  await commentOnIssue(
    repo.owner,
    repo.name,
    number,
    `${FEEDBACK_MARKER}\n${text}`,
  );
}

/** Best effort: the run has already started, so a failure only loses the link. */
export async function saveSession(
  repo: Repo,
  number: number,
  url: string | null,
) {
  if (!url) return;
  try {
    await commentOnIssue(repo.owner, repo.name, number, sessionComment(url));
  } catch (error) {
    console.warn("[patchboard] could not save the session link:", error);
  }
}

/** Works for issues and pull requests. */
export async function closeItem(repo: Repo, number: number) {
  await ghFetch(`/repos/${repo.fullName}/issues/${number}`, {
    method: "PATCH",
    body: JSON.stringify({ state: "closed" }),
  });
}

/** `sha` pins the merge to the version you looked at. */
export async function mergePull(repo: Repo, number: number, sha: string) {
  await ghFetch(`/repos/${repo.fullName}/pulls/${number}/merge`, {
    method: "PUT",
    body: JSON.stringify({ sha, merge_method: "merge" }),
  });
}

export async function readDrawing(id: string, n: string): Promise<Buffer> {
  return readAsset(`drawings/${id}/${n}.svg`);
}

async function readAsset(path: string): Promise<Buffer> {
  const file = await ghFetch<{ content: string }>(
    `/repos/${ASSET_REPO.fullName}/contents/${path}?ref=${ASSET_BRANCH}`,
  );
  return Buffer.from(file.content, "base64");
}

export async function readScreenshot(id: string, n: string): Promise<Buffer> {
  return readAsset(`screenshots/${id}/${n}.jpg`);
}

async function ensureAssetBranch(): Promise<void> {
  const base = `/repos/${ASSET_REPO.fullName}`;
  const ref = await ghFetch(`${base}/git/ref/heads/${ASSET_BRANCH}`, {
    optional: true,
  });
  if (ref) return;
  const main = await ghFetch<{ object: { sha: string } }>(
    `${base}/git/ref/heads/main`,
  );
  await ghFetch(`${base}/git/refs`, {
    method: "POST",
    body: JSON.stringify({
      ref: `refs/heads/${ASSET_BRANCH}`,
      sha: main.object.sha,
    }),
  });
}

export async function createNote(input: NoteInput): Promise<Note> {
  const repo = findNoteRepo(input.repo)!;
  const id = randomUUID().slice(0, 8);
  const paths = input.screenshots.map((_, i) => screenshotPath(id, i));

  if (paths.length) {
    await ensureAssetBranch();
    // One at a time: parallel writes to one branch conflict.
    for (const [i, content] of input.screenshots.entries()) {
      await ghFetch(`/repos/${ASSET_REPO.fullName}/contents/${paths[i]}`, {
        method: "PUT",
        body: JSON.stringify({
          message: `Patchboard screenshot ${id}/${i + 1}`,
          content,
          branch: ASSET_BRANCH,
        }),
      });
    }
  }

  const issue = await ghFetch<GhNote>(`/repos/${repo.fullName}/issues`, {
    method: "POST",
    body: JSON.stringify(buildIssue(input, paths)),
  });
  return {
    repo: repo.fullName,
    repoName: repo.name,
    number: issue.number,
    ...noteHeading(issue.title, issue.body),
    result: null,
    htmlUrl: issue.html_url,
    status: "new",
    pull: null,
    updatedAt: issue.updated_at,
  };
}

export async function markStage(
  repo: string,
  number: number,
  mode: GreenlightMode,
): Promise<void> {
  const labels = `/repos/${repo}/issues/${number}/labels`;
  // A later step's label would hide the one being started again.
  const later = { explore: ["plan", "build"], plan: ["build"], build: [] };
  for (const stale of later[mode] as GreenlightMode[]) {
    await ghFetch(`${labels}/${encodeURIComponent(MODE_LABEL[stale])}`, {
      method: "DELETE",
      optional: true,
    });
  }
  // GitHub creates missing labels when they are added to an issue.
  await ghFetch(labels, {
    method: "POST",
    body: JSON.stringify({ labels: [MODE_LABEL[mode]] }),
  });
}
