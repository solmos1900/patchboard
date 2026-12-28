import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isUnread, markRead, parseRead } from "./note-read";

describe("note read state", () => {
  it("is unread until opened, and again after a newer result", () => {
    assert.equal(isUnread({}, "a#1", "plan:1"), true);
    const read = markRead({}, "a#1", "plan:1");
    assert.equal(isUnread(read, "a#1", "plan:1"), false);
    assert.equal(isUnread(read, "a#1", "plan:2"), true);
  });
  it("is never unread without a result", () => {
    assert.equal(isUnread({}, "a#1", null), false);
  });
  it("survives bad storage", () => {
    assert.deepEqual(parseRead(null), {});
    assert.deepEqual(parseRead("nope"), {});
    assert.deepEqual(parseRead('["x"]'), {});
    assert.deepEqual(parseRead('{"a#1":"plan:1","b":2}'), { "a#1": "plan:1" });
  });
});
