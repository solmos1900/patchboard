import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatRelative, isWithinDays } from "./dates";

describe("formatRelative", () => {
  it("formats recent times in plain English", () => {
    const now = new Date("2026-03-14T12:00:00Z");
    assert.equal(formatRelative("2026-03-14T11:59:30Z", now), "just now");
    assert.equal(formatRelative("2026-03-14T10:00:00Z", now), "2 hours ago");
    assert.equal(formatRelative("2026-03-11T12:00:00Z", now), "3 days ago");
  });
});

describe("isWithinDays", () => {
  it("includes stamps inside the window", () => {
    const now = new Date("2026-03-14T12:00:00Z");
    assert.equal(isWithinDays("2026-03-01T12:00:00Z", 14, now), true);
    assert.equal(isWithinDays("2026-02-01T12:00:00Z", 14, now), false);
  });
});
