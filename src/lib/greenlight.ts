/** Pure: the request that starts the Patchboard Claude scheduled task. */
import {
  ANTHROPIC_VERSION,
  ROUTINE_FIRE_BETA,
  isRoutineFireUrl,
} from "./fix-webhook-request";

export const GREENLIGHT_MODES = ["explore", "plan", "build"] as const;
export type GreenlightMode = (typeof GREENLIGHT_MODES)[number];
/** `revise` updates an existing pull request, so it targets a PR number. */
export type TaskMode = GreenlightMode | "revise";
export const MODE_LABEL: Record<GreenlightMode, string> = {
  explore: "patchboard: exploring",
  plan: "patchboard: planning",
  build: "patchboard: building",
};

export function buildGreenlightRequest(input: {
  url: string;
  key?: string;
  mode: TaskMode;
  repo: string;
  number: number;
}): { headers: Record<string, string>; body: string } {
  const target = input.mode === "revise" ? "pr" : "issue";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (input.key) headers.Authorization = `Bearer ${input.key}`;
  if (!isRoutineFireUrl(input.url)) {
    const { mode, repo, number } = input;
    return { headers, body: JSON.stringify({ mode, repo, [target]: number }) };
  }
  headers["anthropic-beta"] = ROUTINE_FIRE_BETA;
  headers["anthropic-version"] = ANTHROPIC_VERSION;
  const text =
    `Patchboard greenlight.\n` +
    `mode: ${input.mode}\n` +
    `repo: ${input.repo}\n` +
    `${target}: ${input.number}`;
  return { headers, body: JSON.stringify({ text }) };
}
