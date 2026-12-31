"use client";

import { ChevronLeft, ImagePlus, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { StartButtons } from "@/components/start-buttons";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Textarea } from "@/components/ui/textarea";
import { MAX_SCREENSHOTS, NOTE_REPOS, NOTE_TYPES } from "@/lib/notes";
import { appName, post, startTask } from "@/lib/client-api";
import type { GreenlightMode } from "@/lib/greenlight";
import type { Note } from "@/lib/notes-github";
import { shrinkImage } from "@/lib/shrink-image";

const EMPTY = { description: "", screen: "" };
const DRAFT_KEY = "patchboard-draft";
const APP_KEY = "patchboard-app";

/** Storage is a convenience: private mode and full quotas are ignored. */
function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

export function NotesView() {
  const router = useRouter();
  const [repo, setRepo] = useState<string>(NOTE_REPOS[0].fullName);
  const [type, setType] = useState<string>("");
  const [restored, setRestored] = useState(false);
  const [fields, setFields] = useState(EMPTY);
  const [shots, setShots] = useState<string[]>([]);
  const [saved, setSaved] = useState<Note | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Next.js keeps this page alive while hidden, so leaving it must reset the
  // "Note saved" screen. Effect cleanups run on leave; the typed draft stays.
  const visit = useRef(0);
  const saving = useRef(false);
  useEffect(
    () => () => {
      visit.current += 1;
      setSaved(null);
      setMessage(null);
      // A save still in flight stays busy, so it can't be sent twice.
      if (!saving.current) setBusy(false);
    },
    [],
  );

  const report = (error: unknown) =>
    setMessage(error instanceof Error ? error.message : "Something went wrong");

  // Bring back the last app and any unsent text (after hydration).
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const app = localStorage.getItem(APP_KEY);
        if (NOTE_REPOS.some((r) => r.fullName === app)) setRepo(app!);
        const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null");
        if (draft) {
          const { description = "", screen = "" } = draft;
          setFields({ description, screen });
        }
      } catch {}
      setRestored(true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (restored) remember(DRAFT_KEY, JSON.stringify(fields));
  }, [fields, restored]);

  async function addFiles(files: Iterable<File>) {
    try {
      const images = [...files].filter((f) => f.type.startsWith("image/"));
      const added = await Promise.all(images.map(shrinkImage));
      setShots((current) => [...current, ...added].slice(0, MAX_SCREENSHOTS));
    } catch (error) {
      report(error);
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    saving.current = true;
    const startedOn = visit.current;
    try {
      const { note } = await post<{ note: Note }>("/api/notes", {
        ...fields,
        repo,
        type,
        screenshots: shots,
      });
      setFields(EMPTY);
      setType("");
      setShots([]);
      // Effects don't run while hidden, so clear the stored draft here too.
      remember(DRAFT_KEY, JSON.stringify(EMPTY));
      if (visit.current === startedOn) setSaved(note);
      else setMessage("Note saved");
    } catch (error) {
      report(error);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  async function begin(note: Note, mode: GreenlightMode) {
    setBusy(true);
    setMessage(null);
    const startedOn = visit.current;
    try {
      await startTask(note, mode);
      // Don't pull the owner away if they have already moved on.
      if (visit.current === startedOn) router.push("/");
    } catch (error) {
      report(error);
      setBusy(false);
    }
  }

  const field = (key: keyof typeof EMPTY) => ({
    id: key,
    value: fields[key],
    onChange: (e: { target: { value: string } }) =>
      setFields((f) => ({ ...f, [key]: e.target.value })),
  });
  // text-base: iOS zooms the page on inputs smaller than 16px.
  const input = "h-11 bg-white text-base";
  const chip = (selected: boolean) =>
    cn(
      "min-h-11 rounded-full border px-4 text-sm font-medium",
      selected
        ? "border-teal-700 bg-teal-700 text-white"
        : "border-slate-300 bg-white text-slate-700",
    );

  if (saved) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-3 px-4 py-10">
        <h1 className="text-2xl font-semibold text-slate-900">Note saved</h1>
        <p className="pb-3 text-slate-700">
          {appName(saved.repoName)}: {saved.title}
        </p>
        {message && (
          <p role="alert" className="text-sm text-red-700">
            {message}
          </p>
        )}
        <StartButtons
          type={saved.type}
          busy={busy}
          onStart={(mode) => void begin(saved, mode)}
        />
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="touch"
            disabled={busy}
            onClick={() => {
              setSaved(null);
              setMessage(null);
            }}
          >
            <Plus />
            Add another
          </Button>
          <Button
            variant="outline"
            size="touch"
            disabled={busy}
            onClick={() => router.push("/")}
          >
            Decide later
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-4 pb-10 sm:py-10">
      <header className="mb-3">
        <Link
          href="/"
          className={cn(buttonVariants({ variant: "outline", size: "tap" }), "mb-4 pl-2.5")}
        >
          <ChevronLeft />
          Notes
        </Link>
        <h1 className="text-2xl font-semibold text-slate-900">Add a note</h1>
      </header>

      <form
        onSubmit={save}
        onPaste={(e) => void addFiles(e.clipboardData.files)}
        className="space-y-5"
      >
        <fieldset>
          <legend className="mb-2 text-sm font-medium">App</legend>
          <div className="flex flex-wrap gap-2">
            {NOTE_REPOS.map((r) => (
              <button
                key={r.fullName}
                type="button"
                aria-pressed={repo === r.fullName}
                className={chip(repo === r.fullName)}
                onClick={() => {
                  setRepo(r.fullName);
                  remember(APP_KEY, r.fullName);
                }}
              >
                {appName(r.name)}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="space-y-2">
          <Label htmlFor="description">Description</Label>
          <Textarea
            {...field("description")}
            required
            rows={5}
            maxLength={8000}
            placeholder="What did you notice, or what do you want?"
            className="min-h-32 bg-white text-base"
          />
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap gap-3">
            {shots.map((shot, i) => (
              <div key={i} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`data:image/jpeg;base64,${shot}`}
                  alt={`Screenshot ${i + 1}`}
                  className="h-28 rounded-lg border"
                />
                <button
                  type="button"
                  aria-label={`Remove screenshot ${i + 1}`}
                  onClick={() => setShots((s) => s.filter((_, j) => j !== i))}
                  className="absolute -top-3 -right-3 flex size-11 items-center justify-center"
                >
                  <span className="flex size-6 items-center justify-center rounded-full bg-slate-900 text-xs text-white">
                    ✕
                  </span>
                </button>
              </div>
            ))}
          </div>
          {shots.length < MAX_SCREENSHOTS && (
            <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white text-sm font-medium text-teal-800 focus-within:ring-2 focus-within:ring-teal-600">
              <ImagePlus className="size-5" />
              Add screenshots
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={(e) => {
                  void addFiles(e.target.files ?? []);
                  e.target.value = "";
                }}
              />
            </label>
          )}
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-medium">Type (optional)</legend>
          <div className="flex flex-wrap gap-2">
            {NOTE_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={type === t}
                className={chip(type === t)}
                onClick={() => setType(type === t ? "" : t)}
              >
                {t[0].toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
        </fieldset>

        <details className="rounded-xl border border-slate-200 bg-white/80 px-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-slate-700">
            More (optional)
          </summary>
          <div className="space-y-4 pb-3">
            <div className="space-y-1.5">
              <Label htmlFor="screen">Screen or page</Label>
              <Input {...field("screen")} maxLength={200} className={input} />
            </div>
          </div>
        </details>

        {/* Stays in thumb reach, with feedback right beside the action. */}
        <div className="sticky bottom-0 -mx-4 space-y-2 border-t border-slate-200 bg-white/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur">
          {message && (
            <p role="status" className="text-center text-sm text-slate-700">
              {message}
            </p>
          )}
          <Button
            type="submit"
            disabled={busy || !fields.description.trim()}
            size="touch"
          >
            {busy ? "Working…" : "Save"}
          </Button>
        </div>
      </form>
    </div>
  );
}
