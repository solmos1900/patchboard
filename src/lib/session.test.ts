import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { jwtVerify } from "jose";
import { SESSION_TTL_SECONDS, shouldRenew, signSession } from "./session";

const secret = new TextEncoder().encode("test-secret");

describe("session", () => {
  it("lasts 90 days", async () => {
    const { payload } = await jwtVerify(await signSession(secret), secret);
    assert.equal(payload.exp! - payload.iat!, SESSION_TTL_SECONDS);
    assert.equal(SESSION_TTL_SECONDS, 90 * 86400);
  });
  it("renews only after a day", () => {
    assert.equal(shouldRenew(1000, 1000 + 3600), false);
    assert.equal(shouldRenew(1000, 1000 + 90000), true);
  });
  it("rejects the wrong secret", async () => {
    const token = await signSession(secret);
    await assert.rejects(jwtVerify(token, new TextEncoder().encode("other")));
  });
});
