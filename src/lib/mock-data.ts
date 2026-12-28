import { extractSetupChecklist } from "./parse-issue";
import {
  deriveBugNextStep,
  derivePrNextStep,
  deriveWaitingReasons,
  extractPrSummary,
  maxSeverityOf,
} from "./parse-pr";
import { deriveIssueStatus } from "./status";
import type { BugIssue, LinkedBugSummary, ReviewPullRequest } from "./types";

type ReviseNotifyStatus = "skipped" | "ok" | "failed";

type MockIssueSeed = Omit<BugIssue, "nextStep" | "closedAt"> & {
  closedAt?: string | null;
};

export const MOCK_ISSUES: MockIssueSeed[] = [
  {
    id: "mock-habits-42",
    number: 42,
    title: "Race condition can drop a saved habit when two edits overlap",
    url: "https://api.github.com/repos/your-username/habit-tracker/issues/42",
    htmlUrl: "https://github.com/your-username/habit-tracker/issues/42",
    state: "open",
    repo: "your-username/habit-tracker",
    repoName: "habit-tracker",
    severity: "critical",
    labels: ["bug", "severity: critical"],
    approved: false,
    needsFollowUp: false,
    revised: false,
    needsSetup: false,
    setupChecklist: [],
    latestComment: null,
    latestCommentUrl: null,
    linkedPullRequests: [],
    hasOpenFixPr: false,
    status: "needs_review",
    whyNeedsFixing:
      "Two quick edits to the same habit can overwrite each other, so a save you thought worked quietly disappears.",
    whatCouldHappen:
      "You lose work you already typed, and the app looks like it saved when it did not.",
    technicalMarkdown: `## Technical details

**File:** [\`src/lib/habits/store.ts:118\`](https://github.com/your-username/habit-tracker/blob/main/src/lib/habits/store.ts#L118)

**Impact:** Concurrent \`PUT\` requests race on the in-memory map; the later write wins without merge.

**Repro:**
1. Open the same habit in two tabs.
2. Edit different fields and save within ~200ms.
3. Refresh — one of the edits is gone.

**Suggested fix:** Optimistic concurrency with an \`updatedAt\` check, or serialize writes per habit id.

Found by automated scan of commit \`a1b2c3d\`.`,
    body: `## In plain English

**Why this needs fixing:** Two quick edits to the same habit can overwrite each other, so a save you thought worked quietly disappears.

**What could happen if it's not fixed:** You lose work you already typed, and the app looks like it saved when it did not.

## Technical details

**File:** [\`src/lib/habits/store.ts:118\`](https://github.com/your-username/habit-tracker/blob/main/src/lib/habits/store.ts#L118)

**Impact:** Concurrent \`PUT\` requests race on the in-memory map; the later write wins without merge.

**Repro:**
1. Open the same habit in two tabs.
2. Edit different fields and save within ~200ms.
3. Refresh — one of the edits is gone.

**Suggested fix:** Optimistic concurrency with an \`updatedAt\` check, or serialize writes per habit id.

Found by automated scan of commit \`a1b2c3d\`.`,
    createdAt: "2026-03-10T14:22:00Z",
    updatedAt: "2026-03-12T09:01:00Z",
  },
  {
    id: "mock-habits-51",
    number: 51,
    title: "Empty habit title crashes the weekly review page",
    url: "https://api.github.com/repos/your-username/habit-tracker/issues/51",
    htmlUrl: "https://github.com/your-username/habit-tracker/issues/51",
    state: "open",
    repo: "your-username/habit-tracker",
    repoName: "habit-tracker",
    severity: "high",
    labels: ["bug", "severity: high", "fix-approved"],
    approved: true,
    needsFollowUp: false,
    revised: false,
    needsSetup: false,
    setupChecklist: [],
    latestComment: null,
    latestCommentUrl: null,
    linkedPullRequests: [],
    hasOpenFixPr: false,
    status: "approved",
    whyNeedsFixing:
      "If a habit somehow has a blank title, opening Weekly Review throws a hard error instead of showing the rest of your list.",
    whatCouldHappen:
      "Weekly Review becomes unusable until you fix the bad record by hand.",
    technicalMarkdown: `## Technical details

**File:** [\`src/app/review/page.tsx:64\`](https://github.com/your-username/habit-tracker/blob/main/src/app/review/page.tsx#L64)

**Impact:** \`title.trim()\` is called without a nullish guard; empty string still flows into a layout that assumes length > 0.

**Repro:** Seed a habit with \`title: ""\` and visit \`/review\`.

**Suggested fix:** Default empty titles to "Untitled habit" and skip sorting keys that assume non-empty strings.

Found by automated scan of commit \`b4e5f6a\`.`,
    body: "",
    createdAt: "2026-03-11T10:00:00Z",
    updatedAt: "2026-03-13T16:40:00Z",
  },
  {
    id: "mock-resume-18",
    number: 18,
    title: "PDF export truncates the skills section on mobile widths",
    url: "https://api.github.com/repos/your-username/resume-builder/issues/18",
    htmlUrl: "https://github.com/your-username/resume-builder/issues/18",
    state: "open",
    repo: "your-username/resume-builder",
    repoName: "resume-builder",
    severity: "medium",
    labels: ["bug", "severity: medium"],
    approved: false,
    needsFollowUp: false,
    revised: false,
    needsSetup: false,
    setupChecklist: [],
    latestComment: null,
    latestCommentUrl: null,
    linkedPullRequests: [
      {
        number: 22,
        title: "fix: clamp skills section height in PDF layout",
        url: "https://github.com/your-username/resume-builder/pull/22",
        state: "open",
      },
    ],
    hasOpenFixPr: true,
    status: "has_fix_pr",
    whyNeedsFixing:
      "When you export a PDF after editing on a phone-sized viewport, the skills chips at the bottom get cut off.",
    whatCouldHappen:
      "You send a resume missing skills employers should see.",
    technicalMarkdown: `## Technical details

**File:** [\`src/components/pdf/SkillsBlock.tsx:41\`](https://github.com/your-username/resume-builder/blob/main/src/components/pdf/SkillsBlock.tsx#L41)

**Impact:** Fixed \`maxHeight\` from a mobile preview leaks into the print stylesheet.

**Repro:** Resize to 390px wide, export PDF, open the file — skills wrap off-page.

**Suggested fix:** Scope the max-height to the on-screen preview only; use \`@media print\` / PDF root styles without the clamp.

Found by automated scan of commit \`c7d8e9f\`.`,
    body: "",
    createdAt: "2026-03-08T18:12:00Z",
    updatedAt: "2026-03-14T11:20:00Z",
  },
  {
    id: "mock-resume-9",
    number: 9,
    title: "Date range formatter shows NaN for missing end dates",
    url: "https://api.github.com/repos/your-username/resume-builder/issues/9",
    htmlUrl: "https://github.com/your-username/resume-builder/issues/9",
    state: "closed",
    repo: "your-username/resume-builder",
    repoName: "resume-builder",
    severity: "low",
    labels: ["bug", "severity: low"],
    approved: false,
    needsFollowUp: false,
    revised: false,
    needsSetup: false,
    setupChecklist: [],
    latestComment: null,
    latestCommentUrl: null,
    linkedPullRequests: [],
    hasOpenFixPr: false,
    status: "closed",
    whyNeedsFixing:
      "Jobs marked as current can render a date range like \"2022 – NaN\" instead of \"Present\".",
    whatCouldHappen:
      "The resume looks unfinished or broken to anyone skimming dates.",
    technicalMarkdown: `## Technical details

**File:** [\`src/lib/format-date.ts:27\`](https://github.com/your-username/resume-builder/blob/main/src/lib/format-date.ts#L27)

**Impact:** \`new Date(undefined)\` produces Invalid Date; year extraction yields \`NaN\`.

**Suggested fix:** Treat falsy end dates as \`"Present"\`.

Found by automated scan of commit \`d0e1f2a\`.`,
    body: "",
    createdAt: "2026-02-20T09:00:00Z",
    updatedAt: "2026-03-01T15:00:00Z",
    closedAt: "2026-03-01T15:00:00Z",
  },
  {
    id: "mock-ffo-77",
    number: 77,
    title: "Optimizer double-counts projected points for stacked WR/TE",
    url: "https://api.github.com/repos/your-username/recipe-box/issues/77",
    htmlUrl:
      "https://github.com/your-username/recipe-box/issues/77",
    state: "open",
    repo: "your-username/recipe-box",
    repoName: "recipe-box",
    severity: "critical",
    labels: ["bug", "severity: critical", "needs-follow-up"],
    approved: false,
    needsFollowUp: true,
    revised: false,
    needsSetup: false,
    setupChecklist: [],
    latestComment:
      "Can you confirm whether this only happens with TE stacks, or also WR/WR from the same QB?",
    latestCommentUrl:
      "https://github.com/your-username/recipe-box/issues/77#issuecomment-9001",
    linkedPullRequests: [],
    hasOpenFixPr: false,
    status: "needs_follow_up",
    whyNeedsFixing:
      "When a WR and TE share a QB stack bonus, projected points get added twice, so the optimizer prefers inflated orders.",
    whatCouldHappen:
      "You lock in a order that looks elite on paper but underperforms once real scoring is applied.",
    technicalMarkdown: `## Technical details

**File:** [\`optimizer/stacking.py:203\`](https://github.com/your-username/recipe-box/blob/main/optimizer/stacking.py#L203)

**Impact:** Stack bonus applied per eligible receiver instead of once per QB stack group.

**Repro:** Build a order with QB + WR + TE from the same team; compare objective value with stack bonus disabled.

**Suggested fix:** Track applied stack keys in a set before adding the bonus.

Found by automated scan of commit \`e3f4a5b\`.`,
    body: "",
    createdAt: "2026-03-13T20:05:00Z",
    updatedAt: "2026-03-14T08:30:00Z",
  },
  {
    id: "mock-ffo-81",
    number: 81,
    title: "Price cap validator allows $50 over when using spare slot",
    url: "https://api.github.com/repos/your-username/recipe-box/issues/81",
    htmlUrl:
      "https://github.com/your-username/recipe-box/issues/81",
    state: "open",
    repo: "your-username/recipe-box",
    repoName: "recipe-box",
    severity: "high",
    labels: ["bug", "severity: high", "needs-setup"],
    approved: false,
    needsFollowUp: false,
    revised: false,
    needsSetup: true,
    setupChecklist: [
      {
        text: "Create a PriceFeed account (or reuse an existing one) and copy a live API key",
        checked: false,
      },
      {
        text: "Add PRICES_API_KEY to the Vercel project env vars for recipe-box",
        checked: false,
      },
      {
        text: "In league settings, turn on “IR counts toward budget limit,” then redeploy",
        checked: false,
      },
    ],
    latestComment: null,
    latestCommentUrl: null,
    linkedPullRequests: [],
    hasOpenFixPr: false,
    status: "needs_review",
    whyNeedsFixing:
      "Orders that use the spare slot can sneak $50 over the budget limit without a warning — and the live price feed also needs your PriceFeed key wired up.",
    whatCouldHappen:
      "You submit an illegal order and get it rejected by the contest site.",
    technicalMarkdown: `## Technical details

**File:** [\`optimizer/price.py:88\`](https://github.com/your-username/recipe-box/blob/main/optimizer/price.py#L88)

**Impact:** Spare items are left out of the total but should still count toward the limit.

**Suggested fix:** Include Spare item cost when \`league.irCountsTowardCap\` is true (default true).

Found by automated scan of commit \`f6a7b8c\`.`,
    body: `## In plain English

**Why this needs fixing:** Orders that use the spare slot can sneak $50 over the budget limit without a warning — and the live price feed also needs your PriceFeed key wired up.

**What could happen if it's not fixed:** You submit an illegal order and get it rejected by the contest site.

## ⚠️ Needs your action outside the code

- [ ] Create a PriceFeed account (or reuse an existing one) and copy a live API key
- [ ] Add \`PRICES_API_KEY\` to the Vercel project env vars for recipe-box
- [ ] In league settings, turn on “IR counts toward budget limit,” then redeploy

## Technical details

**File:** [\`optimizer/price.py:88\`](https://github.com/your-username/recipe-box/blob/main/optimizer/price.py#L88)

**Impact:** Spare items are left out of the total but should still count toward the limit.

**Suggested fix:** Include Spare item cost when \`league.irCountsTowardCap\` is true (default true).

Found by automated scan of commit \`f6a7b8c\`.`,
    createdAt: "2026-03-14T07:45:00Z",
    updatedAt: "2026-03-14T07:45:00Z",
  },
  {
    id: "mock-ffo-60",
    number: 60,
    title: "CSV import ignores items with unicode accents in names",
    url: "https://api.github.com/repos/your-username/recipe-box/issues/60",
    htmlUrl:
      "https://github.com/your-username/recipe-box/issues/60",
    state: "open",
    repo: "your-username/recipe-box",
    repoName: "recipe-box",
    severity: "medium",
    labels: ["bug", "severity: medium", "fix-approved"],
    approved: true,
    needsFollowUp: false,
    revised: false,
    needsSetup: false,
    setupChecklist: [],
    latestComment: null,
    latestCommentUrl: null,
    linkedPullRequests: [
      {
        number: 65,
        title: "fix: normalize item names before CSV join",
        url: "https://github.com/your-username/recipe-box/pull/65",
        state: "open",
      },
    ],
    hasOpenFixPr: true,
    status: "has_fix_pr",
    whyNeedsFixing:
      "Imports drop items whose names include accents, so they never show up.",
    whatCouldHappen:
      "Items quietly vanish and your order pool is thinner than it should be.",
    technicalMarkdown: `## Technical details

**File:** [\`importer/csv_join.py:55\`](https://github.com/your-username/recipe-box/blob/main/importer/csv_join.py#L55)

**Impact:** ASCII-only slugify drops combining marks and fails the join key match.

**Suggested fix:** NFKD normalize + strip combining chars before slugify.

Found by automated scan of commit \`a9b0c1d\`.`,
    body: "",
    createdAt: "2026-03-05T12:00:00Z",
    updatedAt: "2026-03-14T10:00:00Z",
  },
  {
    id: "mock-habits-33",
    number: 33,
    title: "Streak counter resets after DST change",
    url: "https://api.github.com/repos/your-username/habit-tracker/issues/33",
    htmlUrl: "https://github.com/your-username/habit-tracker/issues/33",
    state: "open",
    repo: "your-username/habit-tracker",
    repoName: "habit-tracker",
    severity: "low",
    labels: ["bug", "severity: low", "revised"],
    approved: false,
    needsFollowUp: false,
    revised: true,
    needsSetup: false,
    setupChecklist: [],
    latestComment:
      "Revised the write-up to clarify this only affects users whose local timezone observes DST, and updated the suggested fix to format day keys in the user's timezone.",
    latestCommentUrl:
      "https://github.com/your-username/habit-tracker/issues/33#issuecomment-9002",
    linkedPullRequests: [],
    hasOpenFixPr: false,
    status: "needs_review",
    whyNeedsFixing:
      "Around daylight saving time, a completed day can look like it was missed, resetting your streak.",
    whatCouldHappen:
      "You lose streak credit even though you checked in on time in local hours.",
    technicalMarkdown: `## Technical details

**File:** [\`src/lib/streaks.ts:19\`](https://github.com/your-username/habit-tracker/blob/main/src/lib/streaks.ts#L19)

**Impact:** Day keys are derived with \`toISOString().slice(0, 10)\` (UTC) instead of the user's local calendar date.

**Suggested fix:** Format day keys with the user's timezone (or store timezone-aware local dates).

Found by automated scan of commit \`b2c3d4e\`.`,
    body: "",
    createdAt: "2026-03-09T22:10:00Z",
    updatedAt: "2026-03-14T12:00:00Z",
  },
];

let mockCommentSeq = 9000;

function seedToIssue(seed: MockIssueSeed): BugIssue {
  const closedAt =
    seed.closedAt ?? (seed.state === "closed" ? seed.updatedAt : null);
  const base: BugIssue = {
    ...seed,
    closedAt,
    nextStep: "",
  };
  return refreshIssue(base);
}

const mockStore = new Map<string, BugIssue>(
  MOCK_ISSUES.map((issue) => [issue.id, seedToIssue(issue)]),
);

function refreshIssue(issue: BugIssue): BugIssue {
  issue.needsFollowUp = issue.labels.includes("needs-follow-up");
  issue.revised = issue.labels.includes("revised");
  issue.approved = issue.labels.includes("fix-approved");
  issue.needsSetup = issue.labels.includes("needs-setup");
  if (issue.closedAt === undefined) {
    issue.closedAt = issue.state === "closed" ? issue.updatedAt : null;
  }
  if (issue.body) {
    const fromBody = extractSetupChecklist(issue.body);
    if (fromBody.length > 0) issue.setupChecklist = fromBody;
  }
  issue.status = deriveIssueStatus(issue);
  issue.nextStep = deriveBugNextStep(issue);
  return issue;
}

export function getMockIssues(): BugIssue[] {
  return Array.from(mockStore.values()).map((issue) => {
    const cloned = structuredClone(issue);
    return refreshIssue(cloned);
  });
}

export function mockApprove(id: string): BugIssue {
  const issue = mockStore.get(id);
  if (!issue) throw new Error("Issue not found");
  issue.labels = issue.labels.filter(
    (label) => label !== "needs-follow-up" && label !== "revised",
  );
  if (!issue.labels.includes("fix-approved")) {
    issue.labels = [...issue.labels, "fix-approved"];
  }
  issue.needsFollowUp = false;
  issue.revised = false;
  issue.approved = true;
  issue.updatedAt = new Date().toISOString();
  return structuredClone(refreshIssue(issue));
}

export function mockUnapprove(id: string): BugIssue {
  const issue = mockStore.get(id);
  if (!issue) throw new Error("Issue not found");
  issue.labels = issue.labels.filter((label) => label !== "fix-approved");
  issue.approved = false;
  issue.updatedAt = new Date().toISOString();
  return structuredClone(refreshIssue(issue));
}

export function mockComment(
  id: string,
  body: string,
): {
  ok: true;
  body: string;
  issue: BugIssue;
  markedFollowUp: boolean;
  commentId: number;
  commentUrl: string;
  reviseNotify: ReviseNotifyStatus;
} {
  const issue = mockStore.get(id);
  if (!issue) throw new Error("Issue not found");
  if (!body.trim()) throw new Error("Comment cannot be empty");

  const trimmed = body.trim();
  mockCommentSeq += 1;
  const commentId = mockCommentSeq;
  const commentUrl = `${issue.htmlUrl}#issuecomment-${commentId}`;

  issue.latestComment = trimmed;
  issue.latestCommentUrl = commentUrl;
  issue.updatedAt = new Date().toISOString();

  let markedFollowUp = false;
  if (!issue.approved && issue.state === "open") {
    issue.labels = issue.labels.filter((label) => label !== "revised");
    if (!issue.labels.includes("needs-follow-up")) {
      issue.labels = [...issue.labels, "needs-follow-up"];
    }
    issue.revised = false;
    issue.needsFollowUp = true;
    issue.status = deriveIssueStatus(issue);
    markedFollowUp = true;
  }

  return {
    ok: true,
    body: trimmed,
    issue: structuredClone(refreshIssue(issue)),
    markedFollowUp,
    commentId,
    commentUrl,
    // Caller may overwrite after notifyReviseBot; default skipped for offline mock.
    reviseNotify: "skipped",
  };
}

export function mockClearFollowUp(id: string): BugIssue {
  const issue = mockStore.get(id);
  if (!issue) throw new Error("Issue not found");
  issue.labels = issue.labels.filter((label) => label !== "needs-follow-up");
  issue.needsFollowUp = false;
  issue.updatedAt = new Date().toISOString();
  return structuredClone(refreshIssue(issue));
}

export function findMockIssue(
  owner: string,
  repo: string,
  number: number,
): BugIssue | undefined {
  const fullName = `${owner}/${repo}` as BugIssue["repo"];
  return getMockIssues().find(
    (issue) => issue.repo === fullName && issue.number === number,
  );
}

function linkedFromIssue(issue: BugIssue): LinkedBugSummary {
  return {
    number: issue.number,
    title: issue.title,
    htmlUrl: issue.htmlUrl,
    issueId: issue.id,
    severity: issue.severity,
    approved: issue.approved,
    needsSetup: issue.needsSetup,
    state: issue.state,
    approveFirst: issue.state === "open" && !issue.approved,
    setupChecklist: issue.setupChecklist,
  };
}

function buildMockPr(
  partial: Omit<
    ReviewPullRequest,
    | "summary"
    | "reasons"
    | "nextStep"
    | "maxSeverity"
    | "id"
    | "authorIsOwner"
  > & {
    id?: string;
    authorIsOwner?: boolean;
    summary?: string;
  },
): ReviewPullRequest {
  const authorIsOwner = partial.authorIsOwner ?? true;
  const reasons = deriveWaitingReasons({
    repoName: partial.repoName,
    draft: partial.draft,
    isFork: partial.isFork,
    authorIsOwner,
    labels: partial.labels,
    title: partial.title,
    mergeableState: partial.mergeableState,
    linkedBugs: partial.linkedBugs,
  });
  const summary =
    partial.summary ?? extractPrSummary(partial.title, partial.body);
  return {
    ...partial,
    id: partial.id ?? `${partial.repo}#${partial.number}`,
    authorIsOwner,
    summary,
    reasons,
    nextStep: derivePrNextStep({
      state: partial.state,
      merged: partial.merged,
      draft: partial.draft,
      reasons,
      linkedBugs: partial.linkedBugs,
      checkStatus: partial.checkStatus,
      mergeableState: partial.mergeableState,
      mergedAt: partial.mergedAt,
      closedAt: partial.closedAt,
    }),
    maxSeverity: maxSeverityOf(partial.linkedBugs),
  };
}

export function getMockPullRequests(issues?: BugIssue[]): {
  open: ReviewPullRequest[];
  recent: ReviewPullRequest[];
} {
  const byId = new Map(
    (issues ?? getMockIssues()).map((issue) => [issue.id, issue]),
  );
  const resume18 = byId.get("mock-resume-18");
  const ffo60 = byId.get("mock-ffo-60");
  const ffo81 = byId.get("mock-ffo-81");
  const habits51 = byId.get("mock-habits-51");

  const open: ReviewPullRequest[] = [
    buildMockPr({
      number: 55,
      title: "fix: serialize habit writes to stop silent save loss",
      htmlUrl: "https://github.com/your-username/habit-tracker/pull/55",
      repo: "your-username/habit-tracker",
      repoName: "habit-tracker",
      state: "open",
      draft: false,
      merged: false,
      authorLogin: "cursoragent",
      isFork: false,
      labels: [],
      body: `## In plain English

**What was wrong:** Two quick edits could overwrite each other.

**How we fixed it:** Writes for the same habit id now queue so the later save merges cleanly.

Closes #42`,
      linkedBugs: byId.get("mock-habits-42")
        ? [linkedFromIssue(byId.get("mock-habits-42")!)]
        : [],
      checkStatus: "passing",
      mergeableState: "mergeable",
      latestActivity: {
        kind: "commit",
        summary: "Serialize habit map writes per id",
        at: "2026-03-14T11:00:00Z",
        url: "https://github.com/your-username/habit-tracker/pull/55/commits/abc",
      },
      createdAt: "2026-03-13T18:00:00Z",
      updatedAt: "2026-03-14T11:00:00Z",
      closedAt: null,
      mergedAt: null,
    }),
    buildMockPr({
      number: 22,
      title: "fix: clamp skills section height in PDF layout",
      htmlUrl: "https://github.com/your-username/resume-builder/pull/22",
      repo: "your-username/resume-builder",
      repoName: "resume-builder",
      state: "open",
      draft: false,
      merged: false,
      authorLogin: "cursoragent",
      isFork: false,
      labels: [],
      body: `## In plain English

**What was wrong:** Mobile preview max-height leaked into PDF export and cut off skills.

**How we fixed it:** Scoped the clamp to on-screen preview only.

Closes #18`,
      linkedBugs: resume18 ? [linkedFromIssue(resume18)] : [],
      checkStatus: "passing",
      mergeableState: "mergeable",
      latestActivity: {
        kind: "commit",
        summary: "Scope skills max-height to preview",
        at: "2026-03-14T10:30:00Z",
        url: null,
      },
      createdAt: "2026-03-12T09:00:00Z",
      updatedAt: "2026-03-14T10:30:00Z",
      closedAt: null,
      mergedAt: null,
    }),
    buildMockPr({
      number: 65,
      title: "fix: normalize item names before CSV join",
      htmlUrl:
        "https://github.com/your-username/recipe-box/pull/65",
      repo: "your-username/recipe-box",
      repoName: "recipe-box",
      state: "open",
      draft: false,
      merged: false,
      authorLogin: "cursoragent",
      isFork: false,
      labels: [],
      body: `## Plain English

Imported prices dropped accented names. We now NFKD-normalize before join.

Closes #60`,
      linkedBugs: ffo60 ? [linkedFromIssue(ffo60)] : [],
      checkStatus: "pending",
      mergeableState: "mergeable",
      latestActivity: {
        kind: "commit",
        summary: "NFKD normalize item names",
        at: "2026-03-14T09:15:00Z",
        url: null,
      },
      createdAt: "2026-03-13T12:00:00Z",
      updatedAt: "2026-03-14T09:15:00Z",
      closedAt: null,
      mergedAt: null,
    }),
    buildMockPr({
      number: 90,
      title: "Fix #81: Spare items count toward budget + PriceFeed wiring",
      htmlUrl:
        "https://github.com/your-username/recipe-box/pull/90",
      repo: "your-username/recipe-box",
      repoName: "recipe-box",
      state: "open",
      draft: true,
      merged: false,
      authorLogin: "cursoragent",
      isFork: false,
      labels: ["awaiting-setup"],
      body: `## ⚠️ Before merging: do this setup (issue #81 is needs-setup)
- [ ] Add PRICES_API_KEY in Vercel

## In plain English

**What was wrong:** spare slots could sneak $50 over the budget limit.

**How we fixed it:** Spare item cost is included when the league setting says it should count.

Closes #81`,
      linkedBugs: ffo81 ? [linkedFromIssue(ffo81)] : [],
      checkStatus: "passing",
      mergeableState: "mergeable",
      latestActivity: {
        kind: "comment",
        summary: "Draft until PriceFeed key is in Vercel.",
        at: "2026-03-14T08:00:00Z",
        url: null,
      },
      createdAt: "2026-03-14T07:50:00Z",
      updatedAt: "2026-03-14T08:00:00Z",
      closedAt: null,
      mergedAt: null,
    }),
    buildMockPr({
      number: 96,
      title: "Add a paid plan page",
      htmlUrl: "https://github.com/your-username/resume-builder/pull/96",
      repo: "your-username/resume-builder",
      repoName: "resume-builder",
      state: "open",
      draft: false,
      merged: false,
      authorLogin: "your-username",
      isFork: false,
      labels: ["enhancement"],
      body: `## Why
Explain clearly what is free and what is paid.

## What it does
New plan section, pricing toggle, and waitlist dialog.`,
      linkedBugs: [],
      checkStatus: "passing",
      mergeableState: "mergeable",
      latestActivity: {
        kind: "commit",
        summary: "Add paid plan waitlist section",
        at: "2026-03-14T07:00:00Z",
        url: null,
      },
      createdAt: "2026-03-10T15:00:00Z",
      updatedAt: "2026-03-14T07:00:00Z",
      closedAt: null,
      mergedAt: null,
    }),
    buildMockPr({
      number: 12,
      title: "Improve empty-state illustrations on Weekly Review",
      htmlUrl: "https://github.com/your-username/habit-tracker/pull/12",
      repo: "your-username/habit-tracker",
      repoName: "habit-tracker",
      state: "open",
      draft: false,
      merged: false,
      authorLogin: "helpful-outsider",
      authorIsOwner: false,
      isFork: true,
      labels: [],
      body: `## Why
The empty Weekly Review screen looks unfinished.

## What it does
Adds a simple illustration and a clearer call to add a habit.`,
      linkedBugs: [],
      checkStatus: "failing",
      mergeableState: "conflict",
      latestActivity: {
        kind: "comment",
        summary: "Happy to rebase once main moves.",
        at: "2026-03-13T20:00:00Z",
        url: null,
      },
      createdAt: "2026-03-11T11:00:00Z",
      updatedAt: "2026-03-13T20:00:00Z",
      closedAt: null,
      mergedAt: null,
    }),
  ];

  const recent: ReviewPullRequest[] = [
    buildMockPr({
      number: 48,
      title: "fix: default empty habit titles on Weekly Review",
      htmlUrl: "https://github.com/your-username/habit-tracker/pull/48",
      repo: "your-username/habit-tracker",
      repoName: "habit-tracker",
      state: "closed",
      draft: false,
      merged: true,
      authorLogin: "cursoragent",
      isFork: false,
      labels: [],
      body: "Closes #51\n\nEmpty titles no longer crash Weekly Review.",
      linkedBugs: habits51
        ? [{ ...linkedFromIssue(habits51), approveFirst: false }]
        : [],
      checkStatus: "passing",
      mergeableState: "mergeable",
      latestActivity: null,
      createdAt: "2026-03-12T08:00:00Z",
      updatedAt: "2026-03-13T16:45:00Z",
      closedAt: "2026-03-13T16:45:00Z",
      mergedAt: "2026-03-13T16:45:00Z",
    }),
    buildMockPr({
      number: 70,
      title: "fix: treat missing end dates as Present",
      htmlUrl: "https://github.com/your-username/resume-builder/pull/70",
      repo: "your-username/resume-builder",
      repoName: "resume-builder",
      state: "closed",
      draft: false,
      merged: true,
      authorLogin: "cursoragent",
      isFork: false,
      labels: [],
      body: "Closes #9",
      linkedBugs: [],
      checkStatus: "passing",
      mergeableState: "mergeable",
      latestActivity: null,
      createdAt: "2026-03-01T10:00:00Z",
      updatedAt: "2026-03-01T15:05:00Z",
      closedAt: "2026-03-01T15:05:00Z",
      mergedAt: "2026-03-01T15:05:00Z",
    }),
  ];

  return { open, recent };
}
