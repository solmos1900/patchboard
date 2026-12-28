/** Pure: where a note is in its life, from GitHub state. */
import type { GreenlightMode } from "./greenlight";

export const PLAN_MARKER = "<!-- patchboard-plan -->";
export const PR_MARKER = "<!-- patchboard-build -->";
/** On a pull request from the bug fix task, which has no note behind it. */
export const FIX_MARKER = "<!-- patchboard-fix -->";
/** On a comment you sent from Patchboard asking for changes. */
export const FEEDBACK_MARKER = "<!-- patchboard-feedback -->";
/** On the task's comment once it has pushed those changes. */
export const REVISED_MARKER = "<!-- patchboard-revised -->";

export type NoteStatus =
  | "new"
  | "planning"
  | "plan_ready"
  | "building"
  | "review"
  | "done";

export const NOTE_STATUS_LABEL: Record<NoteStatus, string> = {
  new: "Not started",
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
  new: "Claude reads the app and writes a plan for you to check. No code changes yet.",
  planning: "This usually takes a few minutes. You'll get an alert when it's ready.",
  plan_ready:
    "Building makes this change and opens a pull request for you to review.",
  building:
    "Claude is making the change. You'll get an alert when it's ready to review.",
};

const SLOW_MINUTES = { planning: 10, building: 30 };

/**
 * Whether to offer starting a run again. Too early and a second run would
 * duplicate the first, but a run with no session link may never have started.
 */
export function canRestart(
  input: { status: NoteStatus; sessionUrl: string | null; updatedAt: string },
  now: number,
): boolean {
  const { status, sessionUrl, updatedAt } = input;
  if (status !== "planning" && status !== "building") return false;
  if (!sessionUrl) return true;
  return now - Date.parse(updatedAt) >= SLOW_MINUTES[status] * 60_000;
}

export const NOTE_SECTIONS: { title: string; statuses: NoteStatus[] }[] = [
  { title: "Needs you", statuses: ["review", "plan_ready"] },
  { title: "In progress", statuses: ["building", "planning"] },
  { title: "Not started", statuses: ["new"] },
  { title: "Done recently", statuses: ["done"] },
];

export const needsYou = (status: NoteStatus) =>
  status === "review" || status === "plan_ready";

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
  } | null;
  planMark: "reply" | "feedback" | null;
}): NoteStatus {
  const { closed, stage, pr, planMark } = input;
  if (closed || pr?.merged) return "done";
  if (pr?.state === "open") {
    return pr.draft || pr.awaitingChanges ? "building" : "review";
  }
  // A pull request closed without merging puts the note back in your hands.
  if (stage === "build" && !pr) return "building";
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
  if (status !== "review") return null;
  const revised = newest(prComments, REVISED_MARKER);
  return revised ? `changes:${revised}` : `pr:${pull}`;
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
