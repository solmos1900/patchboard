/** Pure: where a note is in its life, from GitHub state. */
import type { GreenlightMode } from "./greenlight";
import type { NoteType } from "./notes";

export const PLAN_MARKER = "<!-- patchboard-plan -->";
export const PR_MARKER = "<!-- patchboard-build -->";
/** On a pull request from the bug fix task, which has no note behind it. */
export const FIX_MARKER = "<!-- patchboard-fix -->";
/** On a comment you sent from Patchboard asking for changes. */
export const FEEDBACK_MARKER = "<!-- patchboard-feedback -->";
/** On the task's comment once it has pushed those changes. */
export const REVISED_MARKER = "<!-- patchboard-revised -->";

/** Starts a feature review comment, followed by its verdict and drawings. */
export const IDEA_MARKER = "<!-- patchboard-idea";

export type NoteStatus =
  | "new"
  | "exploring"
  | "idea_ready"
  | "planning"
  | "plan_ready"
  | "building"
  | "review"
  | "done";

export const NOTE_STATUS_LABEL: Record<NoteStatus, string> = {
  new: "Not started",
  exploring: "Thinking it through",
  idea_ready: "Review ready",
  planning: "Writing the plan",
  plan_ready: "Plan ready to review",
  building: "Building",
  review: "Ready to review and merge",
  done: "Done",
};

/** What is going on, and what your next tap does. */
export const NOTE_STATUS_HINT: Record<
  Exclude<NoteStatus, "review" | "done">,
  string
> = {
  new: "Nothing has started. Pick how to begin.",
  exploring:
    "Claude is weighing this idea. You'll get an alert when the review is ready.",
  idea_ready: "Read the review, then plan it, push back or drop it.",
  planning: "This usually takes a few minutes. You'll get an alert when it's ready.",
  plan_ready:
    "Building makes this change and opens a pull request for you to review.",
  building:
    "Claude is making the change. You'll get an alert when it's ready to review.",
};

const SLOW_MINUTES = { exploring: 10, planning: 10, building: 30 };

/**
 * Whether to offer starting a run again. Too early and a second run would
 * duplicate the first, but a run with no session link may never have started.
 */
export function canRestart(
  input: { status: NoteStatus; sessionUrl: string | null; updatedAt: string },
  now: number,
): boolean {
  const { status, sessionUrl, updatedAt } = input;
  if (status !== "exploring" && status !== "planning" && status !== "building") {
    return false;
  }
  if (!sessionUrl) return true;
  return now - Date.parse(updatedAt) >= SLOW_MINUTES[status] * 60_000;
}

export const NOTE_SECTIONS: { title: string; statuses: NoteStatus[] }[] = [
  { title: "Needs you", statuses: ["review", "plan_ready", "idea_ready"] },
  { title: "In progress", statuses: ["building", "planning", "exploring"] },
  { title: "Not started", statuses: ["new"] },
  { title: "Done recently", statuses: ["done"] },
];

export const needsYou = (status: NoteStatus) =>
  status === "review" || status === "plan_ready" || status === "idea_ready";

const SESSION_URL = /https:\/\/claude\.ai\/code\/[\w-]+/;
const SESSION_MARKER = "<!-- patchboard-session -->";

/** Only Claude session links are kept from a task trigger's reply. */
export function toSessionUrl(value: unknown): string | null {
  return typeof value === "string" && value.match(SESSION_URL)?.[0] === value
    ? value
    : null;
}

/** One line, so it reads cleanly where GitHub previews comments. */
export const sessionComment = (url: string) =>
  `[Watch progress](${url}) ${SESSION_MARKER}`;

/** The newest run you started for this item. */
export function latestSession(
  comments: { body: string; byOwner: boolean }[],
): string | null {
  const found = [...comments]
    .reverse()
    .find((c) => c.byOwner && c.body.includes(SESSION_MARKER));
  return found?.body.match(SESSION_URL)?.[0] ?? null;
}

/** Whether you started a run after `since`. */
export function startedSince(
  comments: { body: string; byOwner: boolean; createdAt: string }[],
  since: string | null,
): boolean {
  if (!since) return false;
  return comments.some(
    (c) =>
      c.byOwner &&
      c.body.includes(SESSION_MARKER) &&
      Date.parse(c.createdAt) > Date.parse(since),
  );
}

/** The newest marked comment decides whose turn it is. */
export function lastMark(
  comments: { body: string; byOwner: boolean }[],
  reply: string,
): "reply" | "feedback" | null {
  for (const { body, byOwner } of [...comments].reverse()) {
    if (!byOwner) continue;
    // Reply first: a plan may quote the feedback marker to explain it.
    if (body.includes(reply)) return "reply";
    if (body.includes(FEEDBACK_MARKER)) return "feedback";
  }
  return null;
}

export function deriveNoteStatus(input: {
  closed: boolean;
  stage: GreenlightMode | null;
  pr: {
    state: "open" | "closed";
    merged: boolean;
    draft: boolean;
    awaitingChanges: boolean;
    /** A new build was started after this one was closed. */
    retried?: boolean;
  } | null;
  planMark: "reply" | "feedback" | null;
  ideaMark: "reply" | "feedback" | null;
}): NoteStatus {
  const { closed, stage, pr, planMark, ideaMark } = input;
  if (closed || pr?.merged) return "done";
  if (pr?.state === "open") {
    return pr.draft || pr.awaitingChanges ? "building" : "review";
  }
  // A pull request closed without merging puts the note back in your hands.
  if (stage === "build" && (!pr || pr.retried)) return "building";
  if (stage === "explore") {
    return ideaMark === "reply" ? "idea_ready" : "exploring";
  }
  if (planMark === "reply") return "plan_ready";
  if (stage === "plan" || planMark === "feedback") return "planning";
  return "new";
}

type Comment = { body: string; byOwner: boolean };

export const hasPlan = (comments: Comment[]) =>
  comments.some((c) => c.byOwner && c.body.includes(PLAN_MARKER));

/**
 * Names the result waiting for you, so a newer one counts as unread again.
 * Null when nothing is waiting.
 */
export function resultId(input: {
  status: NoteStatus;
  comments: (Comment & { id: number })[];
  prComments: (Comment & { id: number })[];
  pull: number | null;
}): string | null {
  const { status, comments, prComments, pull } = input;
  const newest = (list: typeof comments, marker: string) =>
    list.findLast((c) => c.byOwner && c.body.includes(marker))?.id;
  if (status === "plan_ready") return `plan:${newest(comments, PLAN_MARKER)}`;
  if (status === "idea_ready") return `idea:${newest(comments, IDEA_MARKER)}`;
  if (status !== "review") return null;
  const revised = newest(prComments, REVISED_MARKER);
  return revised ? `changes:${revised}` : `pr:${pull}`;
}

export type Verdict = "build" | "smaller" | "skip";
const VERDICTS: Verdict[] = ["build", "smaller", "skip"];

/** A review's verdict and drawings. A bad tag just means neither. */
export function parseIdea(body: string): {
  verdict: Verdict | null;
  drawings: string[];
} {
  let data: { verdict?: unknown; drawings?: unknown } = {};
  try {
    const json = body.match(/<!-- patchboard-idea (\{.*?\}) -->/)?.[1];
    data = JSON.parse(json ?? "{}") ?? {};
  } catch {
    // The review text still shows.
  }
  const drawings = Array.isArray(data.drawings) ? data.drawings : [];
  return {
    verdict: VERDICTS.find((v) => v === data.verdict) ?? null,
    drawings: drawings
      .filter(
        (d): d is string =>
          typeof d === "string" && /^[0-9a-f]{8}\/[12]$/.test(d),
      )
      .slice(0, 2),
  };
}

export const planLabel = (verdict: Verdict | null) =>
  verdict === "smaller"
    ? "Plan the smaller version"
    : verdict === "skip"
      ? "Plan it anyway"
      : "Plan it";

/** The ways to begin a note, the first being the usual one. */
export function startModes(type: NoteType | null): GreenlightMode[] {
  if (type === "feature") return ["explore"];
  return type ? ["build", "plan"] : ["build", "plan", "explore"];
}

export const startLabel = (mode: GreenlightMode, type: NoteType | null) =>
  mode === "build"
    ? "Build now"
    : mode === "plan"
      ? "Write the plan first"
      : type === "feature"
        ? "Think it through"
        : "It's a new idea";

/** A feature is reviewed before it is planned, and planned before it is built. */
export function canRun(
  mode: GreenlightMode,
  type: NoteType | null,
  has: { plan: boolean; idea: boolean; stage?: GreenlightMode | null },
): boolean {
  // Restarting the current step is always allowed: a plan can retitle a note
  // as a feature and then fail, which would otherwise leave it stuck.
  if (type !== "feature" || mode === "explore" || has.stage === mode) return true;
  return mode === "plan" ? has.idea || has.plan : has.plan;
}

export function closesIssue(body: string | null): number | null {
  const match = body?.match(/\bcloses\s+#(\d+)/i);
  return match ? Number(match[1]) : null;
}

export const notePath = (repo: string, number: number) =>
  `/notes/${repo}/${number}`;
export const pullPath = (repo: string, number: number) =>
  `/pulls/${repo}/${number}`;

/** Drop hidden markers and the signature before showing a comment or body. */
export function readable(markdown: string | null): string {
  return (markdown ?? "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\n-{3,}\s*\n+_?(?:🤖 )?Generated (?:by|with) \[Claude Code\][\s\S]*$/, "")
    .trim();
}

/** Split a note's body into its text and its screenshots. */
export function splitNoteBody(body: string | null): {
  text: string;
  screenshots: string[];
} {
  const full = body ?? "";
  const found = full.matchAll(/screenshots\/([0-9a-f]{8})\/([1-4])\.jpg/g);
  return {
    // The type shows as a pill, so its line is left out.
    text: full
      .split(/\n+### Screenshots\n/)[0]
      .replace(/^\*\*Type:\*\* .*\n/, "")
      .replace(/^\n*/, "")
      .replace(/### Description\n/, ""),
    screenshots: [...new Set([...found].map((m) => `${m[1]}/${m[2]}`))],
  };
}
