/** Pure capture logic: validate a note and turn it into a GitHub issue. */
import { DASHBOARD_REPO, OWNER } from "../config";
import { appName } from "./client-api";
import { REPOS } from "./types";

export const NOTE_LABEL = "patchboard";
export const NOTE_TYPES = ["bug", "feature", "change"] as const;
export type NoteType = (typeof NOTE_TYPES)[number];
export const MAX_SCREENSHOTS = 4;
export const MAX_SCREENSHOT_BYTES = 900_000;
export const ASSET_BRANCH = "patchboard-assets";
export const ASSET_REPO = {
  owner: OWNER,
  name: DASHBOARD_REPO,
  fullName: `${OWNER}/${DASHBOARD_REPO}`,
};
/** Apps you can file against: every reviewed repo plus Patchboard itself. */
export const NOTE_REPOS = [...REPOS, ASSET_REPO];

export type NoteInput = {
  repo: string;
  description: string;
  /** The first line, until the plan gives the note a better one. */
  title: string;
  type: NoteType | null;
  screen: string;
  /** JPEG images, base64 without a data: prefix. */
  screenshots: string[];
};

export function findNoteRepo(fullName: string) {
  return NOTE_REPOS.find((r) => r.fullName === fullName) ?? null;
}

const firstLine = (text: string) => text.trim().split("\n")[0].trim();

/** The whole first line, within GitHub's 256-character limit. */
export function titleFrom(description: string): string {
  const line = firstLine(description);
  if (line.length <= 250) return line;
  const cut = line.slice(0, 250);
  const space = cut.lastIndexOf(" ");
  return space > 30 ? cut.slice(0, space) : cut;
}

/** What to show for a note. Planned notes are titled `App/type: sentence`. */
export function noteHeading(
  title: string,
  body: string | null,
): { title: string; type: NoteType | null } {
  const toType = (value: string | undefined) =>
    NOTE_TYPES.find((t) => t === value?.toLowerCase()) ?? null;
  const picked = toType(body?.match(/^\*\*Type:\*\* (\w+)/m)?.[1]);

  const named = title.match(/^([\w -]+?)\/(bug|feature|change):\s*(\S.*)$/i);
  const isApp = (name: string) =>
    NOTE_REPOS.some((r) =>
      [r.name, appName(r.name)].some(
        (n) => n.toLowerCase() === name.trim().toLowerCase(),
      ),
    );
  if (named && isApp(named[1])) {
    return { title: named[3], type: picked ?? toType(named[2]) };
  }

  // Older notes were cut off with "…": the description still has the line.
  if (title.endsWith("…")) {
    const line = firstLine(body?.split("### Description\n")[1] ?? "");
    if (line.startsWith(title.slice(0, -1))) {
      return { title: line, type: picked };
    }
  }
  return { title, type: picked };
}

export function parseNoteInput(
  raw: unknown,
): { note: NoteInput } | { error: string } {
  const o = (raw ?? {}) as Record<string, unknown>;
  const text = (key: string, max: number) =>
    typeof o[key] === "string" ? (o[key] as string).trim().slice(0, max) : "";

  const repo = text("repo", 100);
  if (!findNoteRepo(repo)) return { error: "Pick an app." };
  const description = text("description", 8000);
  if (!description) return { error: "Add a description." };
  const type = NOTE_TYPES.find((t) => t === o.type) ?? null;

  const shots = Array.isArray(o.screenshots) ? o.screenshots : [];
  if (shots.length > MAX_SCREENSHOTS) {
    return { error: `Up to ${MAX_SCREENSHOTS} screenshots.` };
  }
  for (const shot of shots) {
    // "/9j/" is the base64 form of the JPEG magic bytes.
    if (
      typeof shot !== "string" ||
      !shot.startsWith("/9j/") ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(shot)
    ) {
      return { error: "Screenshots must be images." };
    }
    if ((shot.length * 3) / 4 > MAX_SCREENSHOT_BYTES) {
      return { error: "A screenshot is too large." };
    }
  }

  return {
    note: {
      repo,
      description,
      title: titleFrom(description),
      type,
      screen: text("screen", 200),
      screenshots: shots as string[],
    },
  };
}

export function screenshotPath(noteId: string, index: number): string {
  return `screenshots/${noteId}/${index + 1}.jpg`;
}

/** Compact on purpose: this body is all a build agent needs to read. */
export function buildIssue(note: NoteInput, paths: string[]) {
  const lines: string[] = [];
  if (note.type) lines.push(`**Type:** ${note.type}`);
  if (note.screen) lines.push(`**Screen:** ${note.screen}`);
  if (lines.length) lines.push("");
  lines.push("### Description", note.description);
  if (paths.length) {
    lines.push(
      "",
      "### Screenshots",
      `In \`${ASSET_REPO.fullName}\`, branch \`${ASSET_BRANCH}\`:`,
      ...paths.map(
        (p) =>
          `- [\`${p}\`](https://github.com/${ASSET_REPO.fullName}/blob/${ASSET_BRANCH}/${p})`,
      ),
    );
  }
  return {
    title: note.title,
    body: lines.join("\n"),
    labels: [NOTE_LABEL],
  };
}
