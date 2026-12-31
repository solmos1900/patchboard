import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GREENLIGHT_MODES, MODE_LABEL, buildGreenlightRequest } from "./greenlight";

const input = { mode: "plan", repo: "o/r", number: 7, key: "k" } as const;

describe("buildGreenlightRequest", () => {
  it("sends text to a routine trigger", () => {
    const req = buildGreenlightRequest({
      ...input,
      url: "https://api.anthropic.com/v1/claude_code/routines/x/fire",
    });
    assert.match(JSON.parse(req.body).text, /mode: plan\nrepo: o\/r\nissue: 7/);
    assert.equal(req.headers.Authorization, "Bearer k");
    assert.ok(req.headers["anthropic-beta"]);
  });
  it("targets the pull request when revising", () => {
    const req = buildGreenlightRequest({
      ...input,
      mode: "revise",
      url: "https://api.anthropic.com/v1/claude_code/routines/x/fire",
    });
    assert.match(JSON.parse(req.body).text, /mode: revise\nrepo: o\/r\npr: 7/);
  });
  it("asks for a feature review", () => {
    const req = buildGreenlightRequest({
      ...input,
      mode: "explore",
      url: "https://api.anthropic.com/v1/claude_code/routines/x/fire",
    });
    assert.match(JSON.parse(req.body).text, /mode: explore\nrepo: o\/r\nissue: 7/);
    assert.ok(GREENLIGHT_MODES.includes("explore"));
    assert.equal(MODE_LABEL.explore, "patchboard: exploring");
  });
  it("sends JSON elsewhere", () => {
    const req = buildGreenlightRequest({ ...input, url: "https://example.com" });
    assert.deepEqual(JSON.parse(req.body), { mode: "plan", repo: "o/r", issue: 7 });
  });
});
