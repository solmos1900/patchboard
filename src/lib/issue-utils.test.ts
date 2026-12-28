import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { limitGroups } from "./issue-utils";
import type { BugIssue } from "./types";

const bug = (id: string) => ({ id }) as BugIssue;

describe("limitGroups", () => {
  const groups = [
    { severity: "critical", issues: [bug("c1"), bug("c2")] },
    { severity: "high", issues: [bug("h1"), bug("h2"), bug("h3")] },
    { severity: "low", issues: [bug("l1")] },
  ];

  it("keeps the first N issues across groups in order", () => {
    const out = limitGroups(groups, 4);
    assert.deepEqual(
      out.map((g) => [g.severity, g.issues.map((i) => i.id)]),
      [
        ["critical", ["c1", "c2"]],
        ["high", ["h1", "h2"]],
      ],
    );
  });

  it("returns everything when the limit covers all issues", () => {
    assert.equal(
      limitGroups(groups, 100).flatMap((g) => g.issues).length,
      6,
    );
  });
});
