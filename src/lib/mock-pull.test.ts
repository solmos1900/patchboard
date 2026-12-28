import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getMockPullRequests } from "./mock-data";
import { getMockPull } from "./mock-pull";

describe("sample pull request page", () => {
  it("opens every pull request the sample list shows", () => {
    const { open, recent } = getMockPullRequests();
    for (const pr of [...open, ...recent]) {
      const [owner, repo] = pr.repo.split("/");
      const detail = getMockPull(owner, repo, String(pr.number));
      assert.equal(detail?.title, pr.title);
      assert.equal(detail?.state, pr.state);
      assert.equal(detail?.files.length, detail?.changedFiles);
    }
  });

  it("returns nothing for a pull request that isn't in the sample", () => {
    assert.equal(getMockPull("your-username", "habit-tracker", "99999"), null);
  });
});
