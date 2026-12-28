"use client";

import type { IssueCounts, Severity } from "@/lib/types";
import { SEVERITIES } from "@/lib/types";
import { SEVERITY_LABEL, severityBadgeClass } from "@/lib/labels";
import { cn } from "@/lib/utils";

export function SummaryCounts({ counts }: { counts: IssueCounts }) {
  const repos = Object.entries(counts.byRepo).sort(([a], [b]) =>
    a.localeCompare(b),
  );

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-sm text-slate-500">Open for review</p>
          <p className="text-3xl font-semibold tracking-tight text-slate-900">
            {counts.byStatus.needs_review}
            <span className="ml-2 text-base font-normal text-slate-500">
              of {counts.total} scanned
            </span>
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200/80 bg-white/70 p-3 sm:p-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            By severity
          </p>
          <div className="flex flex-wrap gap-2">
            {SEVERITIES.map((severity: Severity) => (
              <span
                key={severity}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium",
                  severityBadgeClass(severity),
                )}
              >
                {SEVERITY_LABEL[severity]}
                <span className="tabular-nums">{counts.bySeverity[severity]}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white/70 p-3 sm:p-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            By repo
          </p>
          <div className="flex flex-wrap gap-2">
            {repos.length === 0 ? (
              <span className="text-sm text-slate-500">No issues</span>
            ) : (
              repos.map(([name, count]) => (
                <span
                  key={name}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
                >
                  {name}
                  <span className="tabular-nums text-slate-900">{count}</span>
                </span>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
