"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  READ_STORAGE_KEY,
  markRead,
  parseRead,
  type ReadNotes,
} from "@/lib/note-read";

let memory: ReadNotes | null = null;
const listeners = new Set<() => void>();

function snapshot(): ReadNotes {
  if (memory) return memory;
  try {
    memory = parseRead(localStorage.getItem(READ_STORAGE_KEY));
  } catch {
    memory = {};
  }
  return memory;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** `read` is null on the server and while hydrating, so nothing flashes. */
export function useReadNotes() {
  const read = useSyncExternalStore(subscribe, snapshot, () => null);
  const open = useCallback((key: string, result: string) => {
    if (snapshot()[key] === result) return;
    memory = markRead(snapshot(), key, result);
    try {
      localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(memory));
    } catch {
      // Private mode or full storage: remembered until the page closes.
    }
    for (const listener of listeners) listener();
  }, []);
  return { read, open };
}
