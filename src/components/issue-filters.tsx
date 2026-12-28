"use client";

import type { IssueStatus, SetupFilter, Severity } from "@/lib/types";
import { ISSUE_STATUSES, REPOS, SETUP_FILTERS, SEVERITIES } from "@/lib/types";
import {
  SEVERITY_LABEL,
  SETUP_FILTER_LABEL,
  STATUS_LABEL,
} from "@/lib/labels";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type FilterState = {
  repo: string;
  severity: string;
  status: string;
  setup: SetupFilter;
};

type Props = {
  value: FilterState;
  onChange: (next: FilterState) => void;
};

export function IssueFilters({ value, onChange }: Props) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="filter-repo" className="text-xs text-slate-500">
            Repo
          </Label>
          <Select
            value={value.repo}
            items={{
              all: "All repos",
              ...Object.fromEntries(REPOS.map((r) => [r.name, r.name])),
            }}
            onValueChange={(repo) => onChange({ ...value, repo: repo ?? "all" })}
          >
            <SelectTrigger id="filter-repo" className="w-full bg-white/80">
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
          <Label htmlFor="filter-severity" className="text-xs text-slate-500">
            Severity
          </Label>
          <Select
            value={value.severity}
            items={{ all: "All severities", ...SEVERITY_LABEL }}
            onValueChange={(severity) =>
              onChange({ ...value, severity: severity ?? "all" })
            }
          >
            <SelectTrigger id="filter-severity" className="w-full bg-white/80">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All severities</SelectItem>
              {SEVERITIES.map((severity: Severity) => (
                <SelectItem key={severity} value={severity}>
                  {SEVERITY_LABEL[severity]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="filter-status" className="text-xs text-slate-500">
            Status
          </Label>
          <Select
            value={value.status}
            items={{ all: "All statuses", ...STATUS_LABEL }}
            onValueChange={(status) =>
              onChange({ ...value, status: status ?? "all" })
            }
          >
            <SelectTrigger id="filter-status" className="w-full bg-white/80">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {ISSUE_STATUSES.map((status: IssueStatus) => (
                <SelectItem key={status} value={status}>
                  {STATUS_LABEL[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs text-slate-500">Setup</Label>
        <div
          role="group"
          aria-label="Filter by setup needs"
          className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200/80 bg-white/80 p-1"
        >
          {SETUP_FILTERS.map((setup) => {
            const selected = value.setup === setup;
            return (
              <button
                key={setup}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange({ ...value, setup })}
                className={cn(
                  "rounded-md px-2 py-2 text-center text-xs font-medium transition sm:text-sm",
                  selected
                    ? setup === "needs_setup"
                      ? "bg-setup/12 text-setup-text shadow-sm"
                      : "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                )}
              >
                {SETUP_FILTER_LABEL[setup]}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
