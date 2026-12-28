import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ANTHROPIC_VERSION,
  ROUTINE_FIRE_BETA,
  buildFixWebhookRequest,
  isRoutineFireUrl,
} from "./fix-webhook-request";

const FIRE_URL =
  "https://api.anthropic.com/v1/claude_code/routines/trig_01ABC/fire";

describe("isRoutineFireUrl", () => {
  it("matches only the Anthropic routine fire endpoint", () => {
    assert.equal(isRoutineFireUrl(FIRE_URL), true);
    assert.equal(isRoutineFireUrl("https://example.com/hook"), false);
    assert.equal(
      isRoutineFireUrl("https://evil.example/v1/claude_code/routines/x/fire"),
      false,
    );
    assert.equal(isRoutineFireUrl("not a url"), false);
  });
});

describe("buildFixWebhookRequest", () => {
  it("sends the scheduled-task fire shape to an API trigger", () => {
    const { headers, body } = buildFixWebhookRequest({
      url: FIRE_URL,
      key: "tok",
      headerName: "X-Custom", // ignored for the fire endpoint
      repo: "your-username/habit-tracker",
      issue: 78,
    });
    assert.equal(headers.Authorization, "Bearer tok");
    assert.equal(headers["anthropic-beta"], ROUTINE_FIRE_BETA);
    assert.equal(headers["anthropic-version"], ANTHROPIC_VERSION);
    assert.equal(headers["X-Custom"], undefined);
    const parsed = JSON.parse(body) as { text: string };
    assert.deepEqual(Object.keys(parsed), ["text"]);
    assert.match(parsed.text, /repo: your-username\/habit-tracker/);
    assert.match(parsed.text, /issue: 78/);
  });

  it("keeps the original body and header for other webhooks", () => {
    const { headers, body } = buildFixWebhookRequest({
      url: "https://example.com/hook",
      key: "k",
      headerName: "X-Key",
      repo: "your-username/habit-tracker",
      issue: 5,
    });
    assert.equal(headers["X-Key"], "k");
    assert.equal(headers["anthropic-beta"], undefined);
    assert.deepEqual(JSON.parse(body), { repo: "your-username/habit-tracker", issue: 5 });
  });
});
