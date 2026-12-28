/**
 * The only file to edit to make Patchboard yours. See docs/SETUP.md.
 */

/** Your GitHub username. Only issues and comments from this account are trusted. */
export const OWNER = "your-username";

/** Your first name, shown at the top of the app. */
export const OWNER_NAME = "Alex";

/**
 * One line per project: just the repository name, spelled as on GitHub,
 * in quotes with a comma after it. All must belong to OWNER. Don't list
 * your copy of Patchboard; it's included automatically.
 */
export const APPS = [
  "habit-tracker",
  "resume-builder",
  "recipe-box",
  "planner",
];

/** Your copy of this repository. */
export const DASHBOARD_REPO = "patchboard";

/**
 * An app in APPS whose pull requests are always flagged for you to merge,
 * or "" for none.
 */
export const MERGE_BY_HAND_APP = "habit-tracker";
