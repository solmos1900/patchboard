/** A single sample pull request, so preview mode works without a GitHub token. */
import { getMockPullRequests } from "./mock-data";
import type { PullDetail } from "./notes-github";

export function getMockPull(
  owner: string,
  repo: string,
  number: string,
): PullDetail | null {
  const { open, recent } = getMockPullRequests();
  const pr = [...open, ...recent].find(
    (p) => p.repo === `${owner}/${repo}` && String(p.number) === number,
  );
  if (!pr) return null;
  return {
    repo: pr.repo,
    repoName: pr.repoName,
    number: pr.number,
    title: pr.title,
    htmlUrl: pr.htmlUrl,
    body: pr.body,
    state: pr.state,
    merged: pr.merged,
    draft: pr.draft,
    byOwner: pr.authorIsOwner,
    headSha: "0".repeat(40),
    conflicts: pr.mergeableState === "conflict",
    checks: pr.checkStatus,
    awaitingChanges: false,
    previewUrl: null,
    sessionUrl: null,
    changedFiles: 1,
    files: [
      {
        filename: "src/example.ts",
        status: "modified",
        additions: 1,
        deletions: 1,
        patch: "@@ -1 +1 @@\n-const saved = false;\n+const saved = true;",
      },
    ],
  };
}
