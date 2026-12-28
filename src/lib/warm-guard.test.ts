import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  WARM_RATE_LIMIT,
  warmCallerTrusted,
  warmRateLimitAllow,
  warmSecretMatches,
} from "./warm-guard";

describe("warmRateLimitAllow", () => {
  it("allows a burst then blocks within the window", () => {
    const key = `test-${Math.random()}`;
    const now = 1_000_000;
    for (let i = 0; i < WARM_RATE_LIMIT; i += 1) {
      assert.equal(warmRateLimitAllow(key, now), true);
    }
    assert.equal(warmRateLimitAllow(key, now + 100), false);
    assert.equal(warmRateLimitAllow(key, now + 60_000), true);
  });
});

describe("warmSecretMatches", () => {
  it("accepts Bearer or dedicated header when secret is set", () => {
    process.env.DASHBOARD_WARM_SECRET = "test-warm-secret";
    try {
      assert.equal(
        warmSecretMatches(
          new Request("http://localhost/api/warm", {
            headers: { Authorization: "Bearer test-warm-secret" },
          }),
        ),
        true,
      );
      assert.equal(
        warmSecretMatches(
          new Request("http://localhost/api/warm", {
            headers: { "x-dashboard-warm-secret": "test-warm-secret" },
          }),
        ),
        true,
      );
      assert.equal(
        warmSecretMatches(
          new Request("http://localhost/api/warm", {
            headers: { Authorization: "Bearer wrong" },
          }),
        ),
        false,
      );
    } finally {
      delete process.env.DASHBOARD_WARM_SECRET;
    }
  });
});

describe("warmCallerTrusted", () => {
  it("trusts Vercel cron header without a shared secret", () => {
    assert.equal(
      warmCallerTrusted(
        new Request("http://localhost/api/warm", {
          headers: { "x-vercel-cron": "1" },
        }),
      ),
      true,
    );
    assert.equal(
      warmCallerTrusted(new Request("http://localhost/api/warm")),
      false,
    );
  });
});
