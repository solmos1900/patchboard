"use client";

import { LoaderCircle, RefreshCw } from "lucide-react";
import type { PullPhase } from "@/hooks/use-pull-to-refresh";
import { cn } from "@/lib/utils";

type Props = {
  phase: PullPhase;
  pullDistance: number;
  threshold: number;
};

export function PullToRefreshIndicator({
  phase,
  pullDistance,
  threshold,
}: Props) {
  const visible =
    phase === "pulling" ||
    phase === "ready" ||
    phase === "refreshing" ||
    phase === "success";

  const progress = Math.min(1, pullDistance / threshold);
  const height =
    phase === "refreshing" || phase === "success"
      ? 56
      : Math.max(0, Math.min(pullDistance, threshold + 16));

  let label = "Pull to refresh";
  if (phase === "ready") label = "Release to refresh";
  if (phase === "refreshing") label = "Refreshing…";
  if (phase === "success") label = "Updated just now";

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className={cn(
        "pointer-events-none flex items-center justify-center overflow-hidden transition-[height,opacity] duration-200 ease-out",
        visible ? "opacity-100" : "opacity-0",
      )}
      style={{ height: visible ? height : 0 }}
      data-phase={phase}
    >
      <div className="flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/95 px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm">
        {phase === "refreshing" ? (
          <LoaderCircle className="size-4 animate-spin text-teal-700" />
        ) : phase === "success" ? (
          <RefreshCw className="size-4 text-emerald-700" />
        ) : (
          <RefreshCw
            className="size-4 text-teal-700 transition-transform duration-150"
            style={{
              transform: `rotate(${progress * 180}deg)`,
            }}
          />
        )}
        <span
          className={cn(
            phase === "success" && "text-emerald-800",
            phase === "ready" && "text-teal-800",
          )}
        >
          {label}
        </span>
      </div>
    </div>
  );
}
