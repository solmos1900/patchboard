import { MERGE_BY_HAND_APP } from "../config";
import type { NoteStatus } from "./note-status";
import type {
  CheckStatus,
  IssueStatus,
  MergeableState,
  Severity,
  SortOrder,
  WaitingReasonId,
} from "./types";

export const SEVERITY_LABEL: Record<Severity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export const STATUS_LABEL: Record<IssueStatus, string> = {
  needs_review: "Needs review",
  needs_follow_up: "Being revised",
  approved: "Approved",
  has_fix_pr: "Has fix PR",
  closed: "Closed",
};

export const SORT_LABEL: Record<SortOrder, string> = {
  severity: "Severity (critical first)",
  newest: "Newest opened",
  oldest: "Oldest opened",
  updated: "Last updated",
};

export const CHECK_STATUS_LABEL: Record<CheckStatus, string> = {
  passing: "Checks passing",
  failing: "Checks failing",
  pending: "Checks running",
  unknown: "Checks unknown",
  unavailable: "Could not load check status",
};

export const MERGEABLE_LABEL: Record<MergeableState, string> = {
  mergeable: "Can merge",
  conflict: "Has conflicts",
  unstable: "Unstable",
  unknown: "Merge status unknown",
};

export const WAITING_REASON_LABEL: Record<WaitingReasonId, string> = {
  merge_by_hand: `Needs your merge: ${MERGE_BY_HAND_APP}`,
  feature_decision: "Feature: your decision",
  awaiting_setup: "Waiting on your setup",
  outside_contributor: "Outside contributor",
  draft: "Still a draft",
  ready_for_review: "Ready for your review",
  merge_conflict: "Has merge conflicts",
  approve_bugs_first: "Approve linked bugs first",
};

/** Teal: your turn. Blue: Claude is working. */
export function noteStatusClass(status: NoteStatus): string {
  switch (status) {
    case "review":
    case "plan_ready":
    case "idea_ready":
      return "bg-teal-100 text-teal-900 border-teal-200";
    case "exploring":
    case "planning":
    case "building":
      return "bg-blue-100 text-blue-800 border-blue-200";
    case "new":
      return "bg-slate-100 text-slate-700 border-slate-300";
    case "done":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
  }
}

export function severityBadgeClass(severity: Severity): string {
  switch (severity) {
    case "critical":
      return "bg-red-100 text-red-800 border-red-200";
    case "high":
      return "bg-orange-100 text-orange-800 border-orange-200";
    case "medium":
      return "bg-amber-100 text-amber-900 border-amber-200";
    case "low":
      return "bg-sky-100 text-sky-800 border-sky-200";
  }
}

export function statusBadgeClass(status: IssueStatus): string {
  switch (status) {
    case "needs_review":
      return "bg-slate-100 text-slate-700 border-slate-200";
    case "needs_follow_up":
      return "bg-yellow-100 text-yellow-900 border-yellow-200";
    case "approved":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "has_fix_pr":
      return "bg-teal-100 text-teal-800 border-teal-200";
    case "closed":
      return "bg-zinc-100 text-zinc-600 border-zinc-200";
  }
}

export function revisedBadgeClass(): string {
  return "bg-blue-100 text-blue-800 border-blue-200";
}

/** GitHub label color D93F0B — clear orange so setup bugs stand apart. */
export function needsSetupBadgeClass(): string {
  return "border-setup/35 bg-setup/10 text-setup-text";
}

export const SETUP_FILTER_LABEL = {
  all: "All bugs",
  needs_setup: "Needs setup",
  code_only: "Code only",
} as const;

export function checkStatusBadgeClass(status: CheckStatus): string {
  switch (status) {
    case "passing":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "failing":
      return "bg-red-100 text-red-800 border-red-200";
    case "pending":
      return "bg-amber-100 text-amber-900 border-amber-200";
    case "unknown":
      return "bg-slate-100 text-slate-600 border-slate-200";
    case "unavailable":
      return "bg-slate-100 text-slate-600 border-slate-200";
  }
}

export function waitingReasonBadgeClass(id: WaitingReasonId): string {
  switch (id) {
    case "awaiting_setup":
      return "border-setup/35 bg-setup/10 text-setup-text";
    case "feature_decision":
      return "bg-violet-100 text-violet-900 border-violet-200";
    case "merge_by_hand":
      return "bg-teal-100 text-teal-900 border-teal-200";
    case "outside_contributor":
      return "bg-sky-100 text-sky-900 border-sky-200";
    case "draft":
      return "bg-slate-100 text-slate-700 border-slate-200";
    case "ready_for_review":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "merge_conflict":
      return "bg-red-100 text-red-800 border-red-200";
    case "approve_bugs_first":
      return "bg-amber-100 text-amber-900 border-amber-200";
  }
}

export function mergeableBadgeClass(state: MergeableState): string {
  switch (state) {
    case "mergeable":
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
    case "conflict":
      return "bg-red-50 text-red-800 border-red-200";
    case "unstable":
      return "bg-amber-50 text-amber-900 border-amber-200";
    case "unknown":
      return "bg-slate-50 text-slate-600 border-slate-200";
  }
}
