import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import { alertFromEvent, verifySignature } from "./github-events";

const repository = { full_name: "your-username/planner", name: "planner" };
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
  it("alerts on the owner's ready and merged Patchboard PRs", () => {
    assert.equal(
      alertFromEvent("pull_request", pr("your-username"))?.title,
      "Ready for review · planner",
    );
    const merged = { ...pr("your-username", { merged: true }), action: "closed" };
    assert.equal(alertFromEvent("pull_request", merged)?.title, "Merged · planner");
  });
  it("opens inside Patchboard", () => {
    const linked = pr("your-username", {
      body: "<!-- patchboard-build -->\nCloses #9",
    });
    assert.equal(
      alertFromEvent("pull_request", linked)?.url,
      "/notes/your-username/planner/9",
    );
    assert.equal(
      alertFromEvent("pull_request", pr("your-username"))?.url,
      "/pulls/your-username/planner/1",
    );
  });
  it("alerts when requested changes are pushed", () => {
    const alert = alertFromEvent("issue_comment", {
      action: "created",
      repository,
      issue: { number: 3, title: "Fix", pull_request: {} },
      comment: {
        body: "<!-- patchboard-revised -->\nDone",
        html_url: "https://example.com/c",
        user: { login: "your-username" },
      },
    });
    assert.equal(alert?.title, "Changes made · planner");
    assert.equal(alert?.body, "Fix\nTap to review them again.");
    assert.equal(alert?.url, "/pulls/your-username/planner/3");
  });
  it("keeps change alerts on the note, and names this app", () => {
    const alert = alertFromEvent("issue_comment", {
      action: "created",
      repository: {
        full_name: "your-username/patchboard",
        name: "patchboard",
      },
      issue: { number: 3, title: "Fix", body: "Closes #2", pull_request: {} },
      comment: {
        body: "<!-- patchboard-revised -->",
        html_url: "https://example.com/c",
        user: { login: "your-username" },
      },
    });
    assert.equal(alert?.title, "Changes made · Patchboard");
    assert.equal(alert?.url, "/notes/your-username/patchboard/2");
  });
  it("ignores drafts, outsiders and unmarked PRs", () => {
    for (const event of [
      pr("your-username", { draft: true }),
      pr("stranger"),
      pr("your-username", { body: "plain" }),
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
      alertFromEvent("issue_comment", event("your-username"))?.title,
      "Plan ready · planner",
    );
    assert.equal(alertFromEvent("issue_comment", event("stranger")), null);
  });
});
