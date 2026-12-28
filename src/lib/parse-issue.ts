import type { SetupChecklistItem, Severity } from "./types";
import { SEVERITIES } from "./types";

const WHY_RE =
  /\*\*Why this needs fixing:\*\*\s*([\s\S]+?)(?=\n\s*\*\*What could happen|\n\s*##|\n\s*\*\*|$)/i;
const WHAT_RE =
  /\*\*What could happen if it's not fixed:\*\*\s*([\s\S]+?)(?=\n\s*##|\n\s*\*\*|$)/i;

/** Matches "## ⚠️ Needs your action outside the code" (emoji optional). */
const SETUP_SECTION_RE =
  /##\s*(?:⚠️\s*)?Needs your action outside the code\s*([\s\S]*?)(?=\n##\s|\n#\s|$)/i;

const CHECKLIST_ITEM_RE = /^\s*[-*]\s*\[([ xX])\]\s*(.+?)\s*$/;

export function extractSetupChecklist(
  body: string | null | undefined,
): SetupChecklistItem[] {
  const text = body ?? "";
  const match = text.match(SETUP_SECTION_RE);
  if (!match?.[1]) return [];

  const items: SetupChecklistItem[] = [];
  for (const line of match[1].split("\n")) {
    const itemMatch = line.match(CHECKLIST_ITEM_RE);
    if (!itemMatch) continue;
    items.push({
      checked: itemMatch[1].toLowerCase() === "x",
      text: itemMatch[2].trim(),
    });
  }
  return items;
}

export function extractPlainEnglish(body: string | null | undefined): {
  whyNeedsFixing: string;
  whatCouldHappen: string;
  technicalMarkdown: string;
} {
  const text = body ?? "";
  const plainSectionMatch = text.match(
    /##\s*In plain English\s*([\s\S]*?)(?=\n##\s|\n#\s|$)/i,
  );
  const plainSection = plainSectionMatch?.[1] ?? text;

  const whyMatch = plainSection.match(WHY_RE) ?? text.match(WHY_RE);
  const whatMatch = plainSection.match(WHAT_RE) ?? text.match(WHAT_RE);

  const whyNeedsFixing = (whyMatch?.[1] ?? "").trim().replace(/\n+/g, " ");
  const whatCouldHappen = (whatMatch?.[1] ?? "").trim().replace(/\n+/g, " ");

  let technicalMarkdown = text;
  if (plainSectionMatch) {
    technicalMarkdown = text
      .replace(plainSectionMatch[0], "")
      .replace(/^\s*\n+/, "")
      .trim();
  } else {
    // Fall back: strip the bold lines we already surfaced
    technicalMarkdown = text
      .replace(WHY_RE, "")
      .replace(WHAT_RE, "")
      .replace(/##\s*In plain English\s*/i, "")
      .trim();
  }

  // Surface the setup checklist separately on cards; drop it from technical details.
  technicalMarkdown = technicalMarkdown
    .replace(SETUP_SECTION_RE, "")
    .replace(/^\s*\n+/, "")
    .trim();

  return { whyNeedsFixing, whatCouldHappen, technicalMarkdown };
}

export function severityFromLabels(labels: string[]): Severity | null {
  for (const severity of SEVERITIES) {
    const needle = `severity: ${severity}`;
    const needleCompact = `severity:${severity}`;
    if (
      labels.some(
        (label) =>
          label.toLowerCase() === needle ||
          label.toLowerCase() === needleCompact,
      )
    ) {
      return severity;
    }
  }
  return null;
}

export function severityRank(severity: Severity): number {
  return SEVERITIES.indexOf(severity);
}
