/** Pure: verify GitHub webhooks and decide which ones deserve an alert. */
import { appName } from "./client-api";
import { createHmac, timingSafeEqual } from "node:crypto";
import {
  FIX_MARKER,
  IDEA_MARKER,
  PLAN_MARKER,
  PR_MARKER,
  REVISED_MARKER,
  closesIssue,
  notePath,
  pullPath,
} from "./note-status";
import { findNoteRepo } from "./notes";
import { REPO_OWNER_LOGIN } from "./types";


export type Alert = { title: string; body: string; url: string };

export function verifySignature(
  payload: string,
  header: string | null,
  secret: string,
): boolean {
  const expected = Buffer.from(
    `sha256=${createHmac("sha256", secret).update(payload).digest("hex")}`,
  );
  const actual = Buffer.from(header ?? "");
  return (
    actual.length === expected.length && timingSafeEqual(actual, expected)
  );
}

type Actor = { login: string };
type Payload = {
  action?: string;
  repository?: { full_name: string; name: string };
  pull_request?: {
    number: number;
    title: string;
    html_url: string;
    body: string | null;
    draft?: boolean;
    merged?: boolean;
    user: Actor;
  };
  issue?: {
    number: number;
    title: string;
    body?: string | null;
    pull_request?: unknown;
  };
  comment?: { body: string; html_url: string; user: Actor };
};

const isOwner = (actor: Actor) => actor.login.toLowerCase() === REPO_OWNER_LOGIN;

export function alertFromEvent(event: string, payload: Payload): Alert | null {
  const repo = payload.repository;
  if (!repo || !findNoteRepo(repo.full_name)) return null;

  // Says what happened and where, then the item, then what tapping does.
  const app = appName(repo.name);
  const alert = (what: string, item: string, next: string, url: string) => ({
    title: `${what} · ${app}`,
    body: `${item}\n${next}`,
    url,
  });
  /**
   * The note a pull request closes, else the pull request itself. Only work
   * built from a note has one; a bug fix closes an ordinary bug.
   */
  const pullUrl = (number: number, text: string | null | undefined) => {
    const note = text?.includes(PR_MARKER) ? closesIssue(text) : null;
    return note
      ? notePath(repo.full_name, note)
      : pullPath(repo.full_name, number);
  };

  if (event === "pull_request" && payload.pull_request) {
    const pr = payload.pull_request;
    // Markers are only trusted from the owner: outsiders can copy them.
    const ours = [PR_MARKER, FIX_MARKER].some((m) => pr.body?.includes(m));
    if (!isOwner(pr.user) || !ours) return null;
    const make = (what: string, next: string) =>
      alert(what, pr.title, next, pullUrl(pr.number, pr.body));
    if (payload.action === "closed" && pr.merged) {
      return make("Merged", "Done. Nothing left to do.");
    }
    if (
      (payload.action === "opened" && !pr.draft) ||
      payload.action === "ready_for_review"
    ) {
      return make("Ready for review", "Tap to check the changes and merge.");
    }
    return null;
  }

  if (event === "issue_comment" && payload.action === "created") {
    const { comment, issue } = payload;
    if (!comment || !issue || !isOwner(comment.user)) return null;
    if (issue.pull_request) {
      return comment.body.includes(REVISED_MARKER)
        ? alert(
            "Changes made",
            issue.title,
            "Tap to review them again.",
            pullUrl(issue.number, issue.body),
          )
        : null;
    }
    if (!comment.body.includes(PLAN_MARKER)) {
      return comment.body.includes(IDEA_MARKER)
        ? alert(
            "Review ready",
            issue.title,
            "Tap to read it and decide.",
            notePath(repo.full_name, issue.number),
          )
        : null;
    }
    return alert(
      "Plan ready",
      issue.title,
      "Tap to read it and start the build.",
      notePath(repo.full_name, issue.number),
    );
  }
  return null;
}
