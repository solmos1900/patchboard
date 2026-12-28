/**
 * Persist collapsed/expanded card state in localStorage.
 * Keys are repo + number (e.g. your-username/habit-tracker#42).
 */

export type CollapseTab = "bugs" | "pulls";

export type CollapseStore = {
  /** true = collapsed for that card id */
  bugs: Record<string, boolean>;
  pulls: Record<string, boolean>;
  /**
   * Tab-level preference from Collapse all / Expand all.
   * null = mixed / per-card only.
   */
  bugsCollapseAll: boolean | null;
  pullsCollapseAll: boolean | null;
  /** Ids already shown at least once — new ids start expanded. */
  seenBugs: string[];
  seenPulls: string[];
};

export const COLLAPSE_STORAGE_KEY = "bug-review:collapse-v1";

export const EMPTY_COLLAPSE_STORE: CollapseStore = {
  bugs: {},
  pulls: {},
  bugsCollapseAll: null,
  pullsCollapseAll: null,
  seenBugs: [],
  seenPulls: [],
};

export type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function cardKey(repo: string, number: number): string {
  return `${repo}#${number}`;
}

export function parseCollapseStore(raw: string | null): CollapseStore {
  if (!raw) return structuredClone(EMPTY_COLLAPSE_STORE);
  try {
    const parsed = JSON.parse(raw) as Partial<CollapseStore>;
    return {
      bugs: parsed.bugs && typeof parsed.bugs === "object" ? parsed.bugs : {},
      pulls:
        parsed.pulls && typeof parsed.pulls === "object" ? parsed.pulls : {},
      bugsCollapseAll:
        parsed.bugsCollapseAll === true || parsed.bugsCollapseAll === false
          ? parsed.bugsCollapseAll
          : null,
      pullsCollapseAll:
        parsed.pullsCollapseAll === true || parsed.pullsCollapseAll === false
          ? parsed.pullsCollapseAll
          : null,
      seenBugs: Array.isArray(parsed.seenBugs)
        ? parsed.seenBugs.filter((id) => typeof id === "string")
        : [],
      seenPulls: Array.isArray(parsed.seenPulls)
        ? parsed.seenPulls.filter((id) => typeof id === "string")
        : [],
    };
  } catch {
    return structuredClone(EMPTY_COLLAPSE_STORE);
  }
}

export function loadCollapseStore(storage: StorageLike): CollapseStore {
  try {
    return parseCollapseStore(storage.getItem(COLLAPSE_STORAGE_KEY));
  } catch {
    return structuredClone(EMPTY_COLLAPSE_STORE);
  }
}

export function saveCollapseStore(
  storage: StorageLike,
  store: CollapseStore,
): void {
  try {
    storage.setItem(COLLAPSE_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Quota / private mode — ignore.
  }
}

/**
 * Whether a card should render collapsed.
 * Unseen (new) cards always start expanded so nothing new is hidden.
 */
export function isCardCollapsed(
  store: CollapseStore,
  tab: CollapseTab,
  id: string,
): boolean {
  const seen = tab === "bugs" ? store.seenBugs : store.seenPulls;
  if (!seen.includes(id)) return false;

  const collapseAll =
    tab === "bugs" ? store.bugsCollapseAll : store.pullsCollapseAll;
  const map = tab === "bugs" ? store.bugs : store.pulls;

  if (collapseAll === true) {
    // Collapse all, unless this card was explicitly expanded afterward.
    return map[id] !== false;
  }
  if (collapseAll === false) {
    // Expand all, unless this card was explicitly collapsed afterward.
    return map[id] === true;
  }
  return map[id] === true;
}

/**
 * Mark ids as seen; new ones stay expanded and are recorded.
 * Under an active Collapse all, new ids are stored as explicitly expanded
 * so nothing new gets hidden after the first render marks them seen.
 */
export function rememberSeenIds(
  store: CollapseStore,
  tab: CollapseTab,
  ids: string[],
): CollapseStore {
  const seenKey = tab === "bugs" ? "seenBugs" : "seenPulls";
  const mapKey = tab === "bugs" ? "bugs" : "pulls";
  const allKey = tab === "bugs" ? "bugsCollapseAll" : "pullsCollapseAll";
  const existing = new Set(store[seenKey]);
  const nextMap = { ...store[mapKey] };
  let changed = false;
  for (const id of ids) {
    if (!existing.has(id)) {
      existing.add(id);
      changed = true;
      if (store[allKey] === true) {
        nextMap[id] = false;
      }
    }
  }
  if (!changed) return store;
  return {
    ...store,
    [seenKey]: Array.from(existing),
    [mapKey]: nextMap,
  };
}

export function toggleCardCollapsed(
  store: CollapseStore,
  tab: CollapseTab,
  id: string,
): CollapseStore {
  const currently = isCardCollapsed(store, tab, id);
  const nextCollapsed = !currently;
  const mapKey = tab === "bugs" ? "bugs" : "pulls";
  const allKey = tab === "bugs" ? "bugsCollapseAll" : "pullsCollapseAll";
  const seenKey = tab === "bugs" ? "seenBugs" : "seenPulls";
  const seen = store[seenKey].includes(id)
    ? store[seenKey]
    : [...store[seenKey], id];

  return {
    ...store,
    [seenKey]: seen,
    [allKey]: null,
    [mapKey]: {
      ...store[mapKey],
      [id]: nextCollapsed,
    },
  };
}

export function setCollapseAll(
  store: CollapseStore,
  tab: CollapseTab,
  collapsed: boolean,
  currentIds: string[],
): CollapseStore {
  const mapKey = tab === "bugs" ? "bugs" : "pulls";
  const allKey = tab === "bugs" ? "bugsCollapseAll" : "pullsCollapseAll";
  const seenKey = tab === "bugs" ? "seenBugs" : "seenPulls";
  const nextMap: Record<string, boolean> = {};
  for (const id of currentIds) {
    nextMap[id] = collapsed;
  }
  const seen = new Set([...store[seenKey], ...currentIds]);
  return {
    ...store,
    [seenKey]: Array.from(seen),
    [allKey]: collapsed,
    [mapKey]: nextMap,
  };
}
