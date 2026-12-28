"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  type CollapseStore,
  type CollapseTab,
  EMPTY_COLLAPSE_STORE,
  cardKey,
  isCardCollapsed,
  loadCollapseStore,
  rememberSeenIds,
  saveCollapseStore,
  setCollapseAll,
  toggleCardCollapsed,
} from "@/lib/collapse-state";

type Listener = () => void;

let memoryStore: CollapseStore | null = null;
const listeners = new Set<Listener>();

function readStore(): CollapseStore {
  if (memoryStore) return memoryStore;
  if (typeof window === "undefined") return EMPTY_COLLAPSE_STORE;
  memoryStore = loadCollapseStore(window.localStorage);
  return memoryStore;
}

function writeStore(next: CollapseStore) {
  memoryStore = next;
  if (typeof window !== "undefined") {
    saveCollapseStore(window.localStorage, next);
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getServerSnapshot(): CollapseStore {
  return EMPTY_COLLAPSE_STORE;
}

/**
 * Client-side collapse preferences backed by localStorage.
 * New (unseen) cards always start expanded.
 */
export function useCollapseStore() {
  const store = useSyncExternalStore(subscribe, readStore, getServerSnapshot);
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

  const persist = useCallback((next: CollapseStore) => {
    writeStore(next);
  }, []);

  const collapsedFor = useCallback(
    (tab: CollapseTab, repo: string, number: number) => {
      if (!hydrated) return false;
      return isCardCollapsed(store, tab, cardKey(repo, number));
    },
    [hydrated, store],
  );

  const toggle = useCallback(
    (tab: CollapseTab, repo: string, number: number) => {
      const id = cardKey(repo, number);
      persist(toggleCardCollapsed(store, tab, id));
    },
    [persist, store],
  );

  const collapseAll = useCallback(
    (tab: CollapseTab, ids: string[]) => {
      persist(setCollapseAll(store, tab, true, ids));
    },
    [persist, store],
  );

  const expandAll = useCallback(
    (tab: CollapseTab, ids: string[]) => {
      persist(setCollapseAll(store, tab, false, ids));
    },
    [persist, store],
  );

  const markSeen = useCallback(
    (tab: CollapseTab, ids: string[]) => {
      if (!hydrated || ids.length === 0) return;
      const next = rememberSeenIds(store, tab, ids);
      if (next !== store) persist(next);
    },
    [hydrated, persist, store],
  );

  return useMemo(
    () => ({
      hydrated,
      store,
      collapsedFor,
      toggle,
      collapseAll,
      expandAll,
      markSeen,
    }),
    [
      hydrated,
      store,
      collapsedFor,
      toggle,
      collapseAll,
      expandAll,
      markSeen,
    ],
  );
}
