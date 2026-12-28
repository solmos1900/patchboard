"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { MERGE_BY_HAND_APP, OWNER_NAME } from "@/config";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCheck,
  LogOut,
  Plus,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import type {
  BugIssue,
  DashboardSummary,
  DashboardView,
  IssueCounts,
  ReviewPullRequest,
  SortOrder,
} from "@/lib/types";
import {
  computeCounts,
  filterIssues,
  BUG_PAGE_SIZE,
  groupBySeverity,
  limitGroups,
} from "@/lib/issue-utils";
import {
  computeDashboardSummary,
  filterPullRequests,
  sortIssuesByOrder,
  sortPullRequests,
} from "@/lib/pr-utils";
import { deriveIssueStatus } from "@/lib/status";
import { deriveBugNextStep } from "@/lib/parse-pr";
import { SEVERITY_LABEL, SORT_LABEL } from "@/lib/labels";
import { DASHBOARD_VIEWS, REPOS } from "@/lib/types";
import { cardKey } from "@/lib/collapse-state";
import { fetchDashboardRefresh } from "@/lib/refresh-client";
import { Button, buttonVariants } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SummaryCounts } from "@/components/summary-counts";
import { IssueFilters, type FilterState } from "@/components/issue-filters";
import { IssueCard } from "@/components/issue-card";
import { PrCard } from "@/components/pr-card";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotesBoard } from "@/components/notes-board";
import { RelativeTime } from "@/components/relative-time";
import { useNotes } from "@/hooks/use-notes";
import { needsYou } from "@/lib/note-status";
import { Toast } from "@/components/toast";
import { CollapseControls } from "@/components/collapse-controls";
import { PullToRefreshIndicator } from "@/components/pull-to-refresh-indicator";
import { useCollapseStore } from "@/hooks/use-collapse-store";
import { usePullToRefresh } from "@/hooks/use-pull-to-refresh";
import { cn } from "@/lib/utils";

type NotifyStatus = "skipped" | "ok" | "failed";

type Props = {
  initialIssues: BugIssue[];
  initialCounts: IssueCounts;
  initialOpenPrs: ReviewPullRequest[];
  initialRecentPrs: ReviewPullRequest[];
  initialSummary: DashboardSummary;
  isMock: boolean;
};

export function Dashboard({
  initialIssues,
  initialCounts,
  initialOpenPrs,
  initialRecentPrs,
  initialSummary,
  isMock,
}: Props) {
  const router = useRouter();
  const [issues, setIssues] = useState(initialIssues);
  const [openPrs, setOpenPrs] = useState(initialOpenPrs);
  const [recentPrs, setRecentPrs] = useState(initialRecentPrs);
  const [summary, setSummary] = useState(initialSummary);
  // The tab lives in the URL so going back returns to the same one.
  const tab = useSearchParams().get("tab");
  const view = DASHBOARD_VIEWS.find((v) => v === tab) ?? "notes";
  const setView = useCallback((next: DashboardView) => {
    window.history.replaceState(
      null,
      "",
      next === "notes" ? "/" : `/?tab=${next}`,
    );
  }, []);
  const { notes, error: notesError, reload: reloadNotes } = useNotes();
  const [filters, setFilters] = useState<FilterState>({
    repo: "all",
    severity: "all",
    status: "needs_review",
    setup: "all",
  });
  const [showFilters, setShowFilters] = useState(false);
  const [prRepo, setPrRepo] = useState("all");
  const [prReason, setPrReason] = useState("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("severity");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [highlightIssueId, setHighlightIssueId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bulkMessage, setBulkMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "error" | "neutral";
  } | null>(null);
  const [pending, startTransition] = useTransition();
  const collapse = useCollapseStore();

  const showToast = useCallback(
    (message: string, tone: "success" | "error" | "neutral") => {
      setToast({ message, tone });
      setTimeout(() => setToast(null), 2500);
    },
    [],
  );

  const counts = useMemo(() => computeCounts(issues), [issues]);
  const liveSummary = useMemo(
    () =>
      computeDashboardSummary(
        issues,
        openPrs,
        recentPrs,
        summary.refreshedAt,
      ),
    [issues, openPrs, recentPrs, summary.refreshedAt],
  );
  const filtered = useMemo(() => {
    const base = filterIssues(issues, filters);
    return sortIssuesByOrder(base, sortOrder);
  }, [issues, filters, sortOrder]);
  const groups = useMemo(() => {
    if (sortOrder === "severity") return groupBySeverity(filtered);
    return filtered.length
      ? [{ severity: filtered[0].severity, issues: filtered }]
      : [];
  }, [filtered, sortOrder]);

  // Render bug cards in batches; the count resets when filters or sort change.
  const listKey = JSON.stringify([filters, sortOrder]);
  const [visible, setVisible] = useState({ key: listKey, count: BUG_PAGE_SIZE });
  const visibleCount = visible.key === listKey ? visible.count : BUG_PAGE_SIZE;
  const visibleGroups = useMemo(
    () => limitGroups(groups, visibleCount),
    [groups, visibleCount],
  );
  const visibleIssues = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount],
  );
  const hiddenCount = Math.max(0, filtered.length - visibleCount);

  const filteredPrs = useMemo(() => {
    const base = filterPullRequests(openPrs, {
      repo: prRepo,
      reason: prReason,
    });
    return sortPullRequests(base, sortOrder);
  }, [openPrs, prRepo, prReason, sortOrder]);

  const filteredRecent = useMemo(() => {
    const base = filterPullRequests(recentPrs, { repo: prRepo });
    return sortPullRequests(base, "updated");
  }, [recentPrs, prRepo]);

  const selectableIds = useMemo(
    () =>
      filtered
        .filter((issue) => issue.state === "open" && !issue.approved)
        .map((issue) => issue.id),
    [filtered],
  );

  useEffect(() => {
    if (!highlightIssueId) return;
    const el = document.getElementById(
      `issue-${highlightIssueId.replace(/[^a-zA-Z0-9_-]/g, "-")}`,
    );
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    const timer = setTimeout(() => setHighlightIssueId(null), 4000);
    return () => clearTimeout(timer);
  }, [highlightIssueId, view]);

  const onSelectChange = useCallback((id: string, value: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (value) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const onIssueUpdate = useCallback((updated: BugIssue) => {
    setIssues((prev) =>
      prev.map((issue) => (issue.id === updated.id ? updated : issue)),
    );
    setSelected((prev) => {
      const next = new Set(prev);
      next.delete(updated.id);
      return next;
    });
  }, []);

  const onOptimisticApprove = useCallback((id: string, approved: boolean) => {
    setIssues((prev) =>
      prev.map((issue) => {
        if (issue.id !== id) return issue;
        let labels = approved
          ? issue.labels.includes("fix-approved")
            ? issue.labels
            : [...issue.labels, "fix-approved"]
          : issue.labels.filter((label) => label !== "fix-approved");
        if (approved) {
          labels = labels.filter(
            (label) => label !== "needs-follow-up" && label !== "revised",
          );
        }
        const next = {
          ...issue,
          approved,
          labels,
          needsFollowUp: approved ? false : issue.needsFollowUp,
          revised: approved ? false : issue.revised,
        };
        next.status = deriveIssueStatus(next);
        next.nextStep = deriveBugNextStep(next);
        return next;
      }),
    );
  }, []);

  function selectAllVisible() {
    setSelected(new Set(selectableIds));
  }

  function clearSelection() {
    setSelected(new Set());
  }

  const applyRefreshPayload = useCallback(
    (data: {
      issues: BugIssue[];
      open: ReviewPullRequest[];
      recent: ReviewPullRequest[];
      summary?: DashboardSummary;
      refreshedAt?: string;
    }) => {
      setIssues(data.issues);
      setOpenPrs(data.open);
      setRecentPrs(data.recent);
      setSummary(
        data.summary ??
          computeDashboardSummary(
            data.issues,
            data.open,
            data.recent,
            data.refreshedAt,
          ),
      );
      setSelected(new Set());
    },
    [],
  );

  /** Shared Refresh path for the header button and pull-to-refresh. */
  const refreshAsync = useCallback(async () => {
    setError(null);
    const [result] = await Promise.all([
      fetchDashboardRefresh(),
      reloadNotes(),
    ]);
    if (!result.ok) {
      setError(result.error);
      throw new Error(result.error);
    }
    applyRefreshPayload(result.data);
  }, [applyRefreshPayload, reloadNotes]);

  function refresh() {
    startTransition(async () => {
      try {
        await refreshAsync();
        showToast("Updated just now", "success");
      } catch {
        // Error already set in refreshAsync.
      }
    });
  }

  const pull = usePullToRefresh({
    onRefresh: refreshAsync,
    disabled: pending,
  });

  function bulkApprove() {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    setError(null);
    setBulkMessage(null);

    const targets = issues.filter(
      (issue) => ids.includes(issue.id) && !issue.approved && issue.state === "open",
    );

    for (const issue of targets) {
      onOptimisticApprove(issue.id, true);
    }

    startTransition(async () => {
      const results = await Promise.allSettled(
        targets.map(async (issue) => {
          const [owner, repo] = issue.repo.split("/");
          const res = await fetch(
            `/api/issues/${owner}/${repo}/${issue.number}/approve`,
            { method: "POST" },
          );
          const data = (await res.json().catch(() => ({}))) as {
            error?: string;
            issue?: BugIssue;
            notify?: NotifyStatus;
          };
          if (!res.ok) throw new Error(data.error || "Approve failed");
          return { issue: data.issue ?? null, notify: data.notify ?? "skipped" };
        }),
      );

      let failed = 0;
      let notifyOk = 0;
      let notifyFailed = 0;
      results.forEach((result, index) => {
        const issue = targets[index];
        if (result.status === "fulfilled") {
          if (result.value.issue) onIssueUpdate(result.value.issue);
          if (result.value.notify === "ok") notifyOk += 1;
          if (result.value.notify === "failed") notifyFailed += 1;
        } else {
          failed += 1;
          onOptimisticApprove(issue.id, false);
        }
      });

      setSelected(new Set());
      if (failed > 0) {
        setError(`${failed} of ${targets.length} approvals failed.`);
      } else {
        setBulkMessage(
          `Approved ${targets.length} issue${targets.length === 1 ? "" : "s"}.`,
        );
        setTimeout(() => setBulkMessage(null), 2500);
      }

      if (notifyFailed > 0) {
        showToast("notify failed", "error");
      } else if (notifyOk > 0) {
        showToast("Fix Bot notified", "success");
      }
    });
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  function openBugFromPr(issueId: string) {
    const nextFilters: FilterState = { ...filters, status: "all", setup: "all" };
    // Make sure the target card is inside the rendered batch.
    const index = sortIssuesByOrder(
      filterIssues(issues, nextFilters),
      sortOrder,
    ).findIndex((issue) => issue.id === issueId);
    setFilters(nextFilters);
    setVisible({
      key: JSON.stringify([nextFilters, sortOrder]),
      count: Math.max(BUG_PAGE_SIZE, index + 1),
    });
    setView("bugs");
    setHighlightIssueId(issueId);
  }

  const groupedForSeverity = sortOrder === "severity";

  const bugCollapseIds = useMemo(
    () => filtered.map((issue) => cardKey(issue.repo, issue.number)),
    [filtered],
  );
  const prCollapseIds = useMemo(
    () => [
      ...filteredPrs.map((pr) => cardKey(pr.repo, pr.number)),
      ...filteredRecent.map((pr) => cardKey(pr.repo, pr.number)),
    ],
    [filteredPrs, filteredRecent],
  );

  const { markSeen } = collapse;

  useEffect(() => {
    markSeen("bugs", bugCollapseIds);
  }, [bugCollapseIds, markSeen]);

  useEffect(() => {
    markSeen("pulls", prCollapseIds);
  }, [prCollapseIds, markSeen]);

  const filterToggle = (
    <Button
      variant="outline"
      size="touch"
      className="sm:hidden"
      aria-expanded={showFilters}
      onClick={() => setShowFilters((open) => !open)}
    >
      <SlidersHorizontal className="size-4" />
      {showFilters ? "Hide filters" : "Filters and sort"}
    </Button>
  );

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-6 pb-28 sm:px-6 sm:py-10">
      <Link
        href="/notes"
        aria-label="Add a note"
        className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 inline-flex h-14 items-center gap-2 rounded-full bg-teal-700 px-5 text-base font-medium text-white shadow-lg active:bg-teal-800 sm:hidden"
      >
        <Plus className="size-5" />
        Add
      </Link>
      <PullToRefreshIndicator
        phase={pull.phase}
        pullDistance={pull.pullDistance}
        threshold={pull.threshold}
      />
      <header className="mb-5 flex items-start justify-between gap-3 sm:mb-8">
        <div>
          <p className="text-sm font-medium text-teal-800">{OWNER_NAME}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Patchboard
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Updated <RelativeTime value={liveSummary.refreshedAt} />
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isMock && (
            <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">
              Mock data
            </span>
          )}
          <Link
            href="/notes"
            className={cn(buttonVariants({ size: "sm" }), "max-sm:hidden")}
          >
            <Plus className="size-4" />
            Add
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={pending}
            aria-label="Refresh"
            className="max-sm:size-11 max-sm:px-0"
          >
            <RefreshCw className={`size-4 ${pending ? "animate-spin" : ""}`} />
            <span className="max-sm:hidden">Refresh</span>
          </Button>
          <ThemeToggle />
          <Button
            variant="outline"
            size="sm"
            onClick={logout}
            aria-label="Log out"
            className="max-sm:size-11 max-sm:px-0"
          >
            <LogOut className="size-4" />
            <span className="max-sm:hidden">Log out</span>
          </Button>
        </div>
      </header>

      <div
        role="tablist"
        aria-label="Sections"
        className="mb-5 grid grid-cols-3 gap-1 rounded-xl border border-slate-200/80 bg-white/80 p-1"
      >
        {(
          [
            ["notes", "Notes", notes?.filter((n) => needsYou(n.status)).length],
            ["bugs", "Bugs", liveSummary.bugsWaiting],
            ["pulls", "PRs", liveSummary.prsWaiting],
          ] as const
        ).map(([id, label, count]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={view === id}
            onClick={() => setView(id)}
            className={cn(
              "min-h-11 rounded-lg px-2 text-sm font-medium transition",
              view === id
                ? "bg-slate-900 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
            )}
          >
            {label}
            {count ? (
              <span className="ml-1.5 tabular-nums opacity-80">{count}</span>
            ) : null}
          </button>
        ))}
      </div>

      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertTitle>Something went wrong</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {bulkMessage && (
        <Alert className="mb-4 border-emerald-200 bg-emerald-50 text-emerald-900">
          <AlertDescription>{bulkMessage}</AlertDescription>
        </Alert>
      )}

      {view === "notes" ? (
        <NotesBoard notes={notes} error={notesError} />
      ) : view === "bugs" ? (
        <>
          {/* Phones get to the list sooner; the filters cover the same ground. */}
          <div className="mb-6 hidden sm:block">
            <SummaryCounts counts={counts.total ? counts : initialCounts} />
          </div>

          <div className="mb-4 space-y-3">
            {filterToggle}
            <div className={cn("space-y-3", !showFilters && "max-sm:hidden")}>
            <IssueFilters value={filters} onChange={setFilters} />

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs text-slate-500">Sort</Label>
                <Select
                  value={sortOrder}
                  items={SORT_LABEL}
                  onValueChange={(value) =>
                    setSortOrder((value as SortOrder) ?? "severity")
                  }
                >
                  <SelectTrigger className="w-full bg-white/80">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(SORT_LABEL) as SortOrder[]).map((key) => (
                      <SelectItem key={key} value={key}>
                        {SORT_LABEL[key]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            </div>

            {/* On phones these appear with the filters, or once you select. */}
            <div
              className={cn(
                "flex flex-wrap items-center gap-2",
                !showFilters && selected.size === 0 && "max-sm:hidden",
              )}
            >
              <Button
                size="sm"
                variant="outline"
                onClick={selectAllVisible}
                disabled={selectableIds.length === 0}
              >
                Select all visible
              </Button>
              {selected.size > 0 && (
                <>
                  <Button size="sm" variant="outline" onClick={clearSelection}>
                    Clear selection
                  </Button>
                  <Button size="sm" onClick={bulkApprove} disabled={pending}>
                    <CheckCheck />
                    Approve selected ({selected.size})
                  </Button>
                </>
              )}
              <CollapseControls
                disabled={filtered.length === 0}
                onCollapseAll={() =>
                  collapse.collapseAll("bugs", bugCollapseIds)
                }
                onExpandAll={() => collapse.expandAll("bugs", bugCollapseIds)}
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white/60 px-6 py-16 text-center">
              <p className="text-base font-medium text-slate-800">
                No matching issues
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Try clearing filters or refreshing after the next scan.
              </p>
            </div>
          ) : groupedForSeverity ? (
            <div className="space-y-8">
              {visibleGroups.map((group) => (
                <section key={group.severity} className="space-y-3">
                  <div className="flex items-baseline gap-2">
                    <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                      {SEVERITY_LABEL[group.severity]}
                    </h2>
                    <span className="text-xs tabular-nums text-slate-400">
                      {groups.find((g) => g.severity === group.severity)
                        ?.issues.length ?? group.issues.length}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {group.issues.map((issue) => (
                      <IssueCard
                        key={issue.id}
                        issue={issue}
                        selected={selected.has(issue.id)}
                        highlighted={highlightIssueId === issue.id}
                        onSelectChange={onSelectChange}
                        onIssueUpdate={onIssueUpdate}
                        onOptimisticApprove={onOptimisticApprove}
                        onToast={showToast}
                        onOpenPulls={() => setView("pulls")}
                        collapsed={collapse.collapsedFor(
                          "bugs",
                          issue.repo,
                          issue.number,
                        )}
                        onToggleCollapsed={() =>
                          collapse.toggle("bugs", issue.repo, issue.number)
                        }
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {visibleIssues.map((issue) => (
                <IssueCard
                  key={issue.id}
                  issue={issue}
                  selected={selected.has(issue.id)}
                  highlighted={highlightIssueId === issue.id}
                  onSelectChange={onSelectChange}
                  onIssueUpdate={onIssueUpdate}
                  onOptimisticApprove={onOptimisticApprove}
                  onToast={showToast}
                  onOpenPulls={() => setView("pulls")}
                  collapsed={collapse.collapsedFor(
                    "bugs",
                    issue.repo,
                    issue.number,
                  )}
                  onToggleCollapsed={() =>
                    collapse.toggle("bugs", issue.repo, issue.number)
                  }
                />
              ))}
            </div>
          )}

          {hiddenCount > 0 && (
            <div className="mt-6 flex justify-center">
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setVisible({
                    key: listKey,
                    count: visibleCount + BUG_PAGE_SIZE,
                  })
                }
              >
                Show {Math.min(BUG_PAGE_SIZE, hiddenCount)} more ({hiddenCount}{" "}
                not shown)
              </Button>
            </div>
          )}
        </>
      ) : (
        <div className="space-y-6">
          {filterToggle}
          <div
            className={cn(
              "grid gap-3 sm:grid-cols-3",
              !showFilters && "max-sm:hidden",
            )}
          >
            <div className="space-y-1.5">
              <Label className="text-xs text-slate-500">Repo</Label>
              <Select
                value={prRepo}
                items={{
                  all: "All repos",
                  ...Object.fromEntries(REPOS.map((r) => [r.name, r.name])),
                }}
                onValueChange={(value) => setPrRepo(value ?? "all")}
              >
                <SelectTrigger className="w-full bg-white/80">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All repos</SelectItem>
                  {REPOS.map((repo) => (
                    <SelectItem key={repo.fullName} value={repo.name}>
                      {repo.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-slate-500">Why it needs you</Label>
              <Select
                value={prReason}
                items={{
                  all: "All reasons",
                  ready_for_review: "Ready for your review",
                  feature_decision: "Feature: your decision",
                  awaiting_setup: "Waiting on your setup",
                  draft: "Still a draft",
                  merge_by_hand: `Needs your merge: ${MERGE_BY_HAND_APP}`,
                  outside_contributor: "Outside contributor",
                  approve_bugs_first: "Approve linked bugs first",
                  merge_conflict: "Has merge conflicts",
                }}
                onValueChange={(value) => setPrReason(value ?? "all")}
              >
                <SelectTrigger className="w-full bg-white/80">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All reasons</SelectItem>
                  <SelectItem value="ready_for_review">
                    Ready for your review
                  </SelectItem>
                  <SelectItem value="feature_decision">
                    Feature: your decision
                  </SelectItem>
                  <SelectItem value="awaiting_setup">
                    Waiting on your setup
                  </SelectItem>
                  <SelectItem value="draft">Still a draft</SelectItem>
                  {MERGE_BY_HAND_APP && (
                    <SelectItem value="merge_by_hand">
                      Needs your merge: {MERGE_BY_HAND_APP}
                    </SelectItem>
                  )}
                  <SelectItem value="outside_contributor">
                    Outside contributor
                  </SelectItem>
                  <SelectItem value="approve_bugs_first">
                    Approve linked bugs first
                  </SelectItem>
                  <SelectItem value="merge_conflict">
                    Has merge conflicts
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-slate-500">Sort</Label>
              <Select
                value={sortOrder}
                items={SORT_LABEL}
                onValueChange={(value) =>
                  setSortOrder((value as SortOrder) ?? "severity")
                }
              >
                <SelectTrigger className="w-full bg-white/80">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(SORT_LABEL) as SortOrder[]).map((key) => (
                    <SelectItem key={key} value={key}>
                      {SORT_LABEL[key]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-2",
              !showFilters && "max-sm:hidden",
            )}
          >
            <CollapseControls
              disabled={prCollapseIds.length === 0}
              onCollapseAll={() => collapse.collapseAll("pulls", prCollapseIds)}
              onExpandAll={() => collapse.expandAll("pulls", prCollapseIds)}
            />
          </div>

          <section className="space-y-3">
            <div className="flex items-baseline gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Waiting on you
              </h2>
              <span className="text-xs tabular-nums text-slate-400">
                {filteredPrs.length}
              </span>
            </div>
            {filteredPrs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center">
                <p className="text-base font-medium text-slate-800">
                  No pull requests waiting
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  When a fix PR or feature needs you, it will show up here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredPrs.map((pr) => (
                  <PrCard
                    key={pr.id}
                    pr={pr}
                    onOpenBug={openBugFromPr}
                    collapsed={collapse.collapsedFor(
                      "pulls",
                      pr.repo,
                      pr.number,
                    )}
                    onToggleCollapsed={() =>
                      collapse.toggle("pulls", pr.repo, pr.number)
                    }
                  />
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <div>
              <div className="flex items-baseline gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  Recently merged or closed
                </h2>
                <span className="text-xs tabular-nums text-slate-400">
                  {filteredRecent.length}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Last 14 days — so you can see what landed without asking.
              </p>
            </div>
            {filteredRecent.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white/60 px-6 py-10 text-center">
                <p className="text-sm text-slate-500">
                  Nothing merged or closed in the last two weeks.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredRecent.map((pr) => (
                  <PrCard
                    key={pr.id}
                    pr={pr}
                    compact
                    onOpenBug={openBugFromPr}
                    collapsed={collapse.collapsedFor(
                      "pulls",
                      pr.repo,
                      pr.number,
                    )}
                    onToggleCollapsed={() =>
                      collapse.toggle("pulls", pr.repo, pr.number)
                    }
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <Toast message={toast?.message ?? null} tone={toast?.tone} />
    </div>
  );
}
