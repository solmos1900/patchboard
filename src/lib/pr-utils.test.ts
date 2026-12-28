import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getMockIssues, getMockPullRequests } from "./mock-data";
import {
  computeDashboardSummary,
  mergePrLinksIntoIssues,
  sortPullRequests,
} from "./pr-utils";
import { MERGE_BY_HAND_APP } from "../config";

// Typed as any string, so the checks compile whatever your settings say.
const mergeByHand: string = MERGE_BY_HAND_APP;

describe("mock pull requests", () => {
  it("includes waiting reasons and cross-links bugs", () => {
    const issues = getMockIssues();
    const { open, recent } = getMockPullRequests(issues);
    assert.ok(open.length >= 4);
    assert.ok(recent.some((pr) => pr.merged));

    const setupPr = open.find((pr) => pr.number === 90);
    assert.ok(setupPr);
    assert.ok(
      setupPr!.reasons.some((r) => r.id === "awaiting_setup"),
      "awaiting-setup PR should explain setup wait",
    );
    assert.ok(
      setupPr!.linkedBugs.some((b) => b.number === 81 && b.needsSetup),
    );

    const habitsPr = open.find((pr) => pr.number === 55);
    // The sample data's habit-tracker is flagged only if the settings name it.
    assert.equal(
      habitsPr!.reasons.some((r) => r.id === "merge_by_hand"),
      mergeByHand === "habit-tracker",
    );
    assert.ok(habitsPr!.reasons.some((r) => r.id === "approve_bugs_first"));

    const linked = mergePrLinksIntoIssues(issues, open);
    const bug42 = linked.find((i) => i.number === 42 && i.repoName === "habit-tracker");
    assert.ok(bug42?.linkedPullRequests.some((pr) => pr.number === 55));
    assert.match(bug42!.nextStep, /PR open: #55/i);

    const summary = computeDashboardSummary(linked, open, recent);
    assert.ok(summary.prsWaiting >= open.length);
    assert.ok(summary.refreshedAt);
  });

  it("sorts by severity then age", () => {
    const { open } = getMockPullRequests(getMockIssues());
    const sorted = sortPullRequests(open, "severity");
    const withSeverity = sorted.filter((pr) => pr.maxSeverity);
    for (let i = 1; i < withSeverity.length; i++) {
      const ranks = { critical: 0, high: 1, medium: 2, low: 3 } as const;
      const prev = ranks[withSeverity[i - 1].maxSeverity!];
      const curr = ranks[withSeverity[i].maxSeverity!];
      assert.ok(prev <= curr);
    }
  });
});
