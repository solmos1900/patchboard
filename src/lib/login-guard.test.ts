import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  LOGIN_FAILURE_LIMIT,
  LOGIN_WINDOW_MS,
  loginBlocked,
  recordLoginFailure,
} from "./login-guard";

describe("login guard", () => {
  it("blocks after too many wrong passwords, then lets you back in", () => {
    for (let i = 0; i < LOGIN_FAILURE_LIMIT; i += 1) {
      assert.equal(loginBlocked("a", 0), false);
      recordLoginFailure("a", 0);
    }
    assert.equal(loginBlocked("a", 0), true);
    assert.equal(loginBlocked("b", 0), false);
    assert.equal(loginBlocked("a", LOGIN_WINDOW_MS), false);
  });
});
