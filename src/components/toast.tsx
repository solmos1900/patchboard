"use client";

import { cn } from "@/lib/utils";

type Props = {
  message: string | null;
  tone?: "success" | "error" | "neutral";
};

export function Toast({ message, tone = "neutral" }: Props) {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "pointer-events-none fixed bottom-5 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-lg px-3.5 py-2 text-sm font-medium shadow-lg",
        tone === "success" && "bg-emerald-800 text-emerald-50",
        tone === "error" && "bg-red-800 text-red-50",
        tone === "neutral" && "bg-slate-900 text-white",
      )}
    >
      {message}
    </div>
  );
}
