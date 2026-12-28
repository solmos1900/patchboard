import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DASHBOARD_CACHE_SECONDS,
  DASHBOARD_SOFT_STALE_SECONDS,
  DASHBOARD_WARM_MIN_AGE_SECONDS,
  serverTimingHeader,
  snapshotAgeMs,
} from "./cache-policy";

describe("dashboard cache policy", () => {
  it("keeps a long-lived Data Cache snapshot with a short soft-stale window", () => {
    assert.ok(
      DASHBOARD_CACHE_SECONDS >= 24 * 60 * 60,
      "snapshot must survive hours of idle via Data Cache SWR",
    );
    assert.ok(DASHBOARD_SOFT_STALE_SECONDS >= 60);
    assert.ok(DASHBOARD_SOFT_STALE_SECONDS < DASHBOARD_CACHE_SECONDS);
    assert.ok(
      DASHBOARD_WARM_MIN_AGE_SECONDS > DASHBOARD_SOFT_STALE_SECONDS,
      "warm no-op window should be longer than soft-stale so visits can refresh first",
    );
  });

  it("returns age from refreshedAt", () => {
    const now = Date.parse("2026-10-25T12:00:00.000Z");
    const refreshedAt = "2026-10-25T11:58:00.000Z";
    assert.equal(snapshotAgeMs(refreshedAt, now), 120_000);
  });

  it("treats invalid stamps as infinitely old", () => {
    assert.equal(
      snapshotAgeMs("not-a-date", Date.now()),
      Number.POSITIVE_INFINITY,
    );
  });

  it("formats Server-Timing without secrets", () => {
    assert.equal(
      serverTimingHeader({ dashboard: 12.6, age: 120000 }),
      "dashboard;dur=13, age;dur=120000",
    );
  });
});
