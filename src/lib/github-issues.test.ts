import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { fetchAllBugIssues } from "./github";
import { APPS, OWNER } from "../config";

const APP = APPS[0];

const realFetch = globalThis.fetch;
const DAY = 24 * 60 * 60 * 1000;

function issue(number: number, extra: Record<string, unknown> = {}) {
  return {
    id: number,
    number,
    title: `Bug ${number}`,
    url: `https://api.github.com/x/${number}`,
    html_url: `https://github.com/x/${number}`,
    state: "open",
    body: "## In plain English\n**Why this needs fixing:** x",
    labels: [{ name: "bug" }, { name: "severity: low" }],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    closed_at: null,
    ...extra,
  };
}

describe("fetchAllBugIssues", () => {
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("paginates open bugs and keeps only recently closed ones", async () => {
    process.env.GITHUB_TOKEN = "test-token";
    const urls: string[] = [];
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input);
      urls.push(url);
      const page = Number(new URL(url).searchParams.get("page"));
      let body: unknown[] = [];
      if (url.includes(`/${APP}/`) && url.includes("state=open")) {
        // 108 open bugs: a full first page, then 8 more.
        body =
          page === 1
            ? Array.from({ length: 100 }, (_, i) => issue(i + 1))
            : page === 2
              ? Array.from({ length: 8 }, (_, i) => issue(101 + i))
              : [];
      } else if (url.includes(`/${APP}/`) && url.includes("state=closed")) {
        body =
          page === 1
            ? [
                issue(200, {
                  state: "closed",
                  closed_at: new Date(Date.now() - 2 * DAY).toISOString(),
                }),
                // Updated recently but closed long ago: must be dropped.
                issue(201, {
                  state: "closed",
                  closed_at: new Date(Date.now() - 40 * DAY).toISOString(),
                }),
              ]
            : [];
      }
      return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof fetch;

    const bugs = await fetchAllBugIssues();
    const habits = bugs.filter((b) => b.repo === `${OWNER}/${APP}`);
    const numbers = new Set(habits.map((b) => b.number));

    assert.equal(habits.filter((b) => b.state === "open").length, 108);
    assert.ok(numbers.has(108), "bugs past the first page are kept");
    assert.ok(numbers.has(200), "recently closed bug is kept");
    assert.ok(!numbers.has(201), "long-closed bug is dropped");
    assert.ok(
      urls.every((u) => !u.includes("state=all")),
      "never re-downloads the full bug history",
    );
    assert.ok(habits.every((b) => b.body === ""), "raw body is not shipped");
  });
});
