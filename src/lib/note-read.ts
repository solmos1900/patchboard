/** Which of Claude's results you have opened, kept on this device. */

/** Note key (repo#number) to the newest result you opened. */
export type ReadNotes = Record<string, string>;

export const READ_STORAGE_KEY = "patchboard-read";

export const noteKey = (repo: string, number: number) => `${repo}#${number}`;

export function parseRead(raw: string | null): ReadNotes {
  try {
    const parsed: unknown = JSON.parse(raw ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(parsed).filter((e) => typeof e[1] === "string"),
    ) as ReadNotes;
  } catch {
    return {};
  }
}

export const isUnread = (
  read: ReadNotes,
  key: string,
  result: string | null,
) => result !== null && read[key] !== result;

export const markRead = (
  read: ReadNotes,
  key: string,
  result: string,
): ReadNotes => ({ ...read, [key]: result });
