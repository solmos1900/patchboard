import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Shared frame for a single note or pull request. */
export function ItemPage({
  back,
  backLabel,
  children,
}: {
  back: string;
  backLabel: string;
  children: ReactNode;
}) {
  return (
    <main className="flex-1">
      <div className="mx-auto w-full max-w-2xl px-4 pt-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))]">
        <Link
          href={back}
          className={cn(buttonVariants({ variant: "outline", size: "tap" }), "mb-4 pl-2.5")}
        >
          <ChevronLeft />
          {backLabel}
        </Link>
        <Suspense
          fallback={<p className="text-sm text-slate-500">Loading…</p>}
        >
          {children}
        </Suspense>
      </div>
    </main>
  );
}

export function ItemProblem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-sm text-slate-700">
      {children}
    </p>
  );
}
