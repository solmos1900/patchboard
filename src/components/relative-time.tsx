import { formatAbsolute, formatRelative } from "@/lib/dates";
import { cn } from "@/lib/utils";

type Props = {
  value: string | null | undefined;
  prefix?: string;
  className?: string;
};

/** Relative time with exact timestamp on hover. */
export function RelativeTime({ value, prefix, className }: Props) {
  if (!value) return null;
  const relative = formatRelative(value);
  const absolute = formatAbsolute(value);
  if (!relative) return null;

  return (
    <time
      dateTime={value}
      title={absolute}
      className={cn("tabular-nums text-slate-500", className)}
    >
      {prefix ? `${prefix} ${relative}` : relative}
    </time>
  );
}
