import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildIssue,
  noteHeading,
  parseNoteInput,
  screenshotPath,
  titleFrom,
} from "./notes";
import { APPS, OWNER } from "../config";

const APP = APPS[0];

const base = {
  repo: `${OWNER}/${APP}`,
  description: "Save button does nothing\nTried twice",
};

describe("parseNoteInput", () => {
  it("accepts a minimal note", () => {
    assert.ok("note" in parseNoteInput(base));
  });
  it("rejects unknown apps", () => {
    assert.ok("error" in parseNoteInput({ ...base, repo: "evil/repo" }));
  });
  it("rejects non-JPEG and oversized screenshots", () => {
    assert.ok("error" in parseNoteInput({ ...base, screenshots: ["aGVsbG8="] }));
    const big = "/9j/" + "A".repeat(1_300_000);
    assert.ok("error" in parseNoteInput({ ...base, screenshots: [big] }));
  });
  it("needs a description", () => {
    assert.ok("error" in parseNoteInput({ ...base, description: " " }));
  });
  it("treats type, title and screen as optional", () => {
    const parsed = parseNoteInput(base);
    assert.ok("note" in parsed);
    assert.equal(parsed.note.type, null);
    assert.equal(parsed.note.title, "Save button does nothing");
  });
  it("keeps the whole first line, with no ellipsis", () => {
    const line = "word ".repeat(40).trim();
    assert.equal(titleFrom(`${line}\nmore`), line);
  });
  it("keeps titles within GitHub's limit, cut at a word", () => {
    const title = titleFrom("word ".repeat(100));
    assert.ok(title.length <= 250 && title.endsWith("word"));
  });
  it("ignores a typed title", () => {
    const parsed = parseNoteInput({ ...base, title: "Mine" });
    assert.ok("note" in parsed);
    assert.equal(parsed.note.title, "Save button does nothing");
  });
});

describe("noteHeading", () => {
  it("splits an App/type title", () => {
    assert.deepEqual(noteHeading("Patchboard/feature: Easier notes", null), {
      title: "Easier notes",
      type: "feature",
    });
  });
  it("prefers the type you picked", () => {
    const body = "**Type:** bug\n\n### Description\nx";
    assert.equal(noteHeading(`${APP}/change: Fix it`, body).type, "bug");
    assert.equal(noteHeading("Plain title", body).type, "bug");
  });
  it("leaves other titles alone", () => {
    assert.deepEqual(noteHeading("UI/bug: overlap", null), {
      title: "UI/bug: overlap",
      type: null,
    });
  });
  it("restores a title that was cut off", () => {
    const body = "### Description\nThe save button does nothing at all\nTwice";
    assert.equal(
      noteHeading("The save button does…", body).title,
      "The save button does nothing at all",
    );
    assert.equal(noteHeading("Something else…", body).title, "Something else…");
  });
});

describe("buildIssue", () => {
  it("labels the issue and links screenshots", () => {
    const parsed = parseNoteInput(base);
    assert.ok("note" in parsed);
    const issue = buildIssue(parsed.note, [screenshotPath("abc", 0)]);
    assert.deepEqual(issue.labels, ["patchboard"]);
    assert.match(issue.body, /screenshots\/abc\/1\.jpg/);
    assert.match(issue.body, /^### Description\nSave button does nothing/);
  });
});
