import { useCallback, useEffect, useState } from "react";
import { useOnReturn } from "./use-on-return";
import { call } from "@/lib/client-api";
import type { Note } from "@/lib/notes-github";

export function useNotes() {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(
    () =>
      call<{ notes: Note[]; failed: string[] }>("/api/notes")
        .then((data) => {
          setNotes(data.notes);
          setError(
            data.failed.length
              ? `Couldn't load notes for ${data.failed.join(", ")}.`
              : null,
          );
        })
        .catch(() => setError("Couldn't load your notes. Pull down to retry.")),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  useOnReturn(reload);

  return { notes, error, reload };
}
