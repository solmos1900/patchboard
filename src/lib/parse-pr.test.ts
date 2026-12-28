import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  deriveBugNextStep,
  derivePrNextStep,
  deriveWaitingReasons,
  extractPrSummary,
  extractReferencedIssueNumbers,
  isLikelyFeaturePr,
} from "./parse-pr";
import { MERGE_BY_HAND_APP } from "../config";

// Typed as any string, so the checks compile whatever your settings say.
const mergeByHand: string = MERGE_BY_HAND_APP;

describe("extractReferencedIssueNumbers", () => {
  it("parses closes/fixes/resolves and plain hashes", () => {
    const nums = extractReferencedIssueNumbers(
      "Fix #87: projections",
      "Closes #42\nSee also #10 and Fixes #3.",
    );
    assert.deepEqual(nums, [3, 10, 42, 87]);
  });
});

describe("extractPrSummary", () => {
  it("prefers In plain English what-was-wrong", () => {
    const summary = extractPrSummary("title", `## In plain English

**What was wrong:** Anyone could sign up with someone else's email.

**How we fixed it:** Signup now requires a verification code.

Closes #42`);
    assert.match(summary, /someone else's email/i);
    assert.match(summary, /verification code/i);
  });

  it("falls back to Why section for feature PRs", () => {
    const summary = extractPrSummary(
      "Market as free forever",
      `## Why
Building resumes stays free; AI is Pro.

## What it does
Adds a waitlist.`,
    );
    assert.match(summary, /Building resumes stays free/i);
  });
});

describe("deriveWaitingReasons", () => {
  it("flags merge-by-hand, drafts, setup, forks, and features", () => {
    const reasons = deriveWaitingReasons({
      repoName: mergeByHand || "any-app",
      draft: true,
      isFork: true,
      authorIsOwner: false,
      labels: ["awaiting-setup"],
      title: "Improve empty-state illustrations",
      mergeableState: "conflict",
      linkedBugs: [
        {
          number: 1,
          title: "x",
          htmlUrl: "",
          issueId: null,
          severity: "high",
          approved: false,
          needsSetup: true,
          state: "open",
          approveFirst: true,
          setupChecklist: [],
        },
      ],
    });
    const ids = reasons.map((r) => r.id);
    // Only flagged when the settings name an app to merge by hand.
    assert.equal(ids.includes("merge_by_hand"), mergeByHand !== "");
    assert.ok(ids.includes("draft"));
    assert.ok(ids.includes("awaiting_setup"));
    assert.ok(ids.includes("outside_contributor"));
    assert.ok(ids.includes("merge_conflict"));
    assert.ok(ids.includes("approve_bugs_first"));
  });

  it("marks enhancement PRs as feature decisions", () => {
    assert.equal(
      isLikelyFeaturePr({
        title: "Market the builder as free forever",
        labels: ["enhancement"],
        linkedBugCount: 0,
      }),
      true,
    );
    assert.equal(
      isLikelyFeaturePr({
        title: "Fix #42: email verification",
        labels: [],
        linkedBugCount: 1,
      }),
      false,
    );
  });
});

describe("next steps", () => {
  it("asks to approve bugs first on PRs", () => {
    const step = derivePrNextStep({
      state: "open",
      merged: false,
      draft: false,
      reasons: [],
      linkedBugs: [
        {
          number: 142,
          title: "bug",
          htmlUrl: "",
          issueId: "x",
          severity: "critical",
          approved: false,
          needsSetup: false,
          state: "open",
          approveFirst: true,
          setupChecklist: [],
        },
      ],
      checkStatus: "passing",
      mergeableState: "mergeable",
      mergedAt: null,
      closedAt: null,
    });
    assert.match(step, /approve bug #142/i);
  });

  it("describes bug waiting states in plain English", () => {
    assert.match(
      deriveBugNextStep({
        state: "open",
        approved: false,
        needsFollowUp: false,
        needsSetup: false,
        hasOpenFixPr: false,
        linkedPullRequests: [],
        closedAt: null,
      }),
      /review and approve/i,
    );
    assert.match(
      deriveBugNextStep({
        state: "open",
        approved: true,
        needsFollowUp: false,
        needsSetup: false,
        hasOpenFixPr: true,
        linkedPullRequests: [{ number: 22, state: "open" }],
        closedAt: null,
      }),
      /PR open: #22/i,
    );
  });
});
