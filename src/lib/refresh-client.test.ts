import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PULL_REFRESH_THRESHOLD,
  fetchDashboardRefresh,
  pullDistanceFromDelta,
  shouldTriggerPullRefresh,
  type FetchLike,
} from "./refresh-client";

describe("refresh-client", () => {
  it("posts to /api/refresh and returns the dashboard payload", async () => {
    const calls: Array<{ input: string; init?: { method?: string } }> = [];
    const fetchFn: FetchLike = async (input, init) => {
      calls.push({ input, init });
      return {
        ok: true,
        async json() {
          return {
            issues: [{ id: "1" }],
            open: [{ id: "pr-1" }],
            recent: [],
            refreshedAt: "2026-10-24T12:00:00.000Z",
            summary: { refreshedAt: "2026-10-24T12:00:00.000Z" },
          };
        },
      };
    };

    const result = await fetchDashboardRefresh(fetchFn);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].input, "/api/refresh");
    assert.equal(calls[0].init?.method, "POST");
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.data.issues.length, 1);
      assert.equal(result.data.open.length, 1);
      assert.equal(result.data.refreshedAt, "2026-10-24T12:00:00.000Z");
    }
  });

  it("surfaces API and network failures without throwing", async () => {
    const apiFail: FetchLike = async () => ({
      ok: false,
      async json() {
        return { error: "GitHub rate limited" };
      },
    });
    const apiResult = await fetchDashboardRefresh(apiFail);
    assert.equal(apiResult.ok, false);
    if (!apiResult.ok) {
      assert.match(apiResult.error, /rate limited/i);
    }

    const networkFail: FetchLike = async () => {
      throw new Error("offline");
    };
    const netResult = await fetchDashboardRefresh(networkFail);
    assert.equal(netResult.ok, false);
    if (!netResult.ok) {
      assert.match(netResult.error, /offline/i);
    }
  });

  it("applies pull resistance and threshold for the indicator", () => {
    assert.equal(pullDistanceFromDelta(-10), 0);
    assert.equal(pullDistanceFromDelta(40), 40);
    assert.ok(pullDistanceFromDelta(200) > PULL_REFRESH_THRESHOLD);
    assert.ok(pullDistanceFromDelta(200) < 200);

    assert.equal(shouldTriggerPullRefresh(PULL_REFRESH_THRESHOLD - 1), false);
    assert.equal(shouldTriggerPullRefresh(PULL_REFRESH_THRESHOLD), true);
    assert.equal(shouldTriggerPullRefresh(PULL_REFRESH_THRESHOLD + 10), true);
  });
});
