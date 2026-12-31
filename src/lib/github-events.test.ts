import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import { alertFromEvent, verifySignature } from "./github-events";
import { APPS, DASHBOARD_REPO, OWNER } from "../config";

const APP = APPS[0];

const repository = { full_name: `${OWNER}/${APP}`, name: APP };
const pr = (login: string, extra = {}) => ({
  action: "opened",
  repository,
  pull_request: {
    number: 1,
    title: "Fix",
    html_url: "https://example.com/1",
    body: "<!-- patchboard-build -->",
    user: { login },
    ...extra,
  },
});

describe("verifySignature", () => {
  it("accepts only the right HMAC", () => {
    const good = `sha256=${createHmac("sha256", "s").update("{}").digest("hex")}`;
    assert.equal(verifySignature("{}", good, "s"), true);
    assert.equal(verifySignature("{ }", good, "s"), false);
    assert.equal(verifySignature("{}", null, "s"), false);
  });
});

describe("alertFromEvent", () => {
  it("alerts when your feature review is ready, and only yours", () => {
    const review = (login: string) => ({
      action: "created",
      repository,
      issue: { number: 5, title: "Mood tracker" },
      comment: {
        body: '<!-- patchboard-idea {"verdict":"skip"} -->\nSkip it',
        html_url: "https://example.com/c",
        user: { login },
      },
    });
    assert.deepEqual(alertFromEvent("issue_comment", review(OWNER)), {
      title: `Review ready · ${APP}`,
      body: "Mood tracker\nTap to read it and decide.",
      url: `/notes/${OWNER}/${APP}/5`,
    });
    assert.equal(alertFromEvent("issue_comment", review("stranger")), null);
  });
  it("alerts on the owner's ready and merged Patchboard PRs", () => {
    assert.equal(
      alertFromEvent("pull_request", pr(OWNER))?.title,
      `Ready for review · ${APP}`,
    );
    const merged = { ...pr(OWNER, { merged: true }), action: "closed" };
    assert.equal(alertFromEvent("pull_request", merged)?.title, `Merged · ${APP}`);
  });
  it("opens inside Patchboard", () => {
    const linked = pr(OWNER, {
      body: "<!-- patchboard-build -->\nCloses #9",
    });
    assert.equal(
      alertFromEvent("pull_request", linked)?.url,
      `/notes/${OWNER}/${APP}/9`,
    );
    assert.equal(
      alertFromEvent("pull_request", pr(OWNER))?.url,
      `/pulls/${OWNER}/${APP}/1`,
    );
  });
  it("alerts on a bug fix PR and opens the PR, not a note", () => {
    const body = "Closes #9\n<!-- patchboard-fix -->";
    const opened = alertFromEvent("pull_request", pr(OWNER, { body }));
    assert.equal(opened?.url, `/pulls/${OWNER}/${APP}/1`);
    const revised = alertFromEvent("issue_comment", {
      action: "created",
      repository,
      issue: { number: 3, title: "Fix", body, pull_request: {} },
      comment: {
        body: "<!-- patchboard-revised -->",
        html_url: "https://example.com/c",
        user: { login: OWNER },
      },
    });
    assert.equal(revised?.url, `/pulls/${OWNER}/${APP}/3`);
  });
  it("alerts when requested changes are pushed", () => {
    const alert = alertFromEvent("issue_comment", {
      action: "created",
      repository,
      issue: { number: 3, title: "Fix", pull_request: {} },
      comment: {
        body: "<!-- patchboard-revised -->\nDone",
        html_url: "https://example.com/c",
        user: { login: OWNER },
      },
    });
    assert.equal(alert?.title, `Changes made · ${APP}`);
    assert.equal(alert?.body, "Fix\nTap to review them again.");
    assert.equal(alert?.url, `/pulls/${OWNER}/${APP}/3`);
  });
  it("keeps change alerts on the note, and names this app", () => {
    const alert = alertFromEvent("issue_comment", {
      action: "created",
      repository: {
        full_name: `${OWNER}/${DASHBOARD_REPO}`,
        name: DASHBOARD_REPO,
      },
      issue: { number: 3, title: "Fix", body: "<!-- patchboard-build -->\nCloses #2", pull_request: {} },
      comment: {
        body: "<!-- patchboard-revised -->",
        html_url: "https://example.com/c",
        user: { login: OWNER },
      },
    });
    assert.equal(alert?.title, "Changes made · Patchboard");
    assert.equal(alert?.url, `/notes/${OWNER}/${DASHBOARD_REPO}/2`);
  });
  it("ignores drafts, outsiders and unmarked PRs", () => {
    for (const event of [
      pr(OWNER, { draft: true }),
      pr("stranger"),
      pr(OWNER, { body: "plain" }),
    ]) {
      assert.equal(alertFromEvent("pull_request", event), null);
    }
  });
  it("alerts on a plan comment from the owner only", () => {
    const event = (login: string) => ({
      action: "created",
      repository,
      issue: { number: 1, title: "Idea" },
      comment: {
        body: "<!-- patchboard-plan -->\nPlan",
        html_url: "https://example.com/c",
        user: { login },
      },
    });
    assert.equal(
      alertFromEvent("issue_comment", event(OWNER))?.title,
      `Plan ready · ${APP}`,
    );
    assert.equal(alertFromEvent("issue_comment", event("stranger")), null);
  });
});
