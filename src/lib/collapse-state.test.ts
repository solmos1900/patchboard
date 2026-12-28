import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  COLLAPSE_STORAGE_KEY,
  EMPTY_COLLAPSE_STORE,
  cardKey,
  isCardCollapsed,
  loadCollapseStore,
  parseCollapseStore,
  rememberSeenIds,
  saveCollapseStore,
  setCollapseAll,
  toggleCardCollapsed,
  type StorageLike,
} from "./collapse-state";

function memoryStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem(key: string) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key: string, value: string) {
      data[key] = value;
    },
  };
}

describe("collapse-state", () => {
  it("builds stable card keys from repo and number", () => {
    assert.equal(cardKey("your-username/habit-tracker", 42), "your-username/habit-tracker#42");
  });

  it("starts unseen cards expanded even when Collapse all is set", () => {
    let store = {
      ...structuredClone(EMPTY_COLLAPSE_STORE),
      bugsCollapseAll: true as boolean | null,
      seenBugs: ["your-username/habit-tracker#1"],
      bugs: { "your-username/habit-tracker#1": true } as Record<string, boolean>,
    };
    assert.equal(isCardCollapsed(store, "bugs", "your-username/habit-tracker#1"), true);
    assert.equal(
      isCardCollapsed(store, "bugs", "your-username/habit-tracker#99"),
      false,
      "new card must start expanded",
    );

    store = rememberSeenIds(store, "bugs", [
      "your-username/habit-tracker#1",
      "your-username/habit-tracker#99",
    ]);
    assert.equal(
      isCardCollapsed(store, "bugs", "your-username/habit-tracker#99"),
      false,
      "new card stays expanded after it is marked seen under Collapse all",
    );
    assert.equal(store.bugs["your-username/habit-tracker#99"], false);
  });

  it("persists per-card toggles and clears the collapse-all flag", () => {
    let store = setCollapseAll(
      EMPTY_COLLAPSE_STORE,
      "bugs",
      true,
      ["your-username/habit-tracker#1", "your-username/habit-tracker#2"],
    );
    assert.equal(store.bugsCollapseAll, true);
    assert.equal(isCardCollapsed(store, "bugs", "your-username/habit-tracker#1"), true);

    store = toggleCardCollapsed(store, "bugs", "your-username/habit-tracker#1");
    assert.equal(store.bugsCollapseAll, null);
    assert.equal(isCardCollapsed(store, "bugs", "your-username/habit-tracker#1"), false);
    assert.equal(isCardCollapsed(store, "bugs", "your-username/habit-tracker#2"), true);
  });

  it("remembers Expand all / Collapse all per tab across save/load", () => {
    const storage = memoryStorage();
    let store = setCollapseAll(EMPTY_COLLAPSE_STORE, "pulls", true, [
      "your-username/habit-tracker#55",
    ]);
    store = setCollapseAll(store, "bugs", false, ["your-username/habit-tracker#42"]);
    saveCollapseStore(storage, store);

    const loaded = loadCollapseStore(storage);
    assert.equal(loaded.pullsCollapseAll, true);
    assert.equal(loaded.bugsCollapseAll, false);
    assert.equal(
      isCardCollapsed(loaded, "pulls", "your-username/habit-tracker#55"),
      true,
    );
    assert.equal(
      isCardCollapsed(loaded, "bugs", "your-username/habit-tracker#42"),
      false,
    );
    assert.equal(storage.data[COLLAPSE_STORAGE_KEY]?.includes("pulls"), true);
  });

  it("tolerates corrupt localStorage JSON", () => {
    const parsed = parseCollapseStore("{not-json");
    assert.deepEqual(parsed, EMPTY_COLLAPSE_STORE);

    const storage = memoryStorage({ [COLLAPSE_STORAGE_KEY]: "{not-json" });
    assert.deepEqual(loadCollapseStore(storage), EMPTY_COLLAPSE_STORE);
  });

  it("Expand all then individual collapse works", () => {
    let store = setCollapseAll(EMPTY_COLLAPSE_STORE, "bugs", false, [
      "a#1",
      "a#2",
    ]);
    assert.equal(isCardCollapsed(store, "bugs", "a#1"), false);
    store = toggleCardCollapsed(store, "bugs", "a#2");
    assert.equal(isCardCollapsed(store, "bugs", "a#1"), false);
    assert.equal(isCardCollapsed(store, "bugs", "a#2"), true);
  });
});
