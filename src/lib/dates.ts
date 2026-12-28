/** Relative + absolute date helpers for dashboard cards. */

const ABSOLUTE_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});

const SHORT_DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function parseIso(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatAbsolute(value: string | null | undefined): string {
  const date = parseIso(value);
  if (!date) return "";
  return ABSOLUTE_FORMAT.format(date);
}

export function formatShortDate(value: string | null | undefined): string {
  const date = parseIso(value);
  if (!date) return "";
  return SHORT_DATE_FORMAT.format(date);
}

/**
 * Plain-English relative time, e.g. "3 days ago", "just now".
 * Falls back to a short date for very old timestamps.
 */
export function formatRelative(
  value: string | null | undefined,
  now: Date = new Date(),
): string {
  const date = parseIso(value);
  if (!date) return "";

  const diffMs = now.getTime() - date.getTime();
  const future = diffMs < 0;
  const abs = Math.abs(diffMs);
  const seconds = Math.round(abs / 1000);
  const minutes = Math.round(seconds / 60);
  const hours = Math.round(minutes / 60);
  const days = Math.round(hours / 24);

  const suffix = future ? "from now" : "ago";

  if (seconds < 45) return future ? "in a moment" : "just now";
  if (minutes < 60) {
    return minutes === 1 ? `1 minute ${suffix}` : `${minutes} minutes ${suffix}`;
  }
  if (hours < 24) {
    return hours === 1 ? `1 hour ${suffix}` : `${hours} hours ${suffix}`;
  }
  if (days < 14) {
    return days === 1 ? `1 day ${suffix}` : `${days} days ${suffix}`;
  }
  if (days < 45) {
    const weeks = Math.round(days / 7);
    return weeks === 1 ? `1 week ${suffix}` : `${weeks} weeks ${suffix}`;
  }
  return formatShortDate(value);
}

export function daysBetween(
  value: string | null | undefined,
  now: Date = new Date(),
): number | null {
  const date = parseIso(value);
  if (!date) return null;
  return Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
}

export function isWithinDays(
  value: string | null | undefined,
  days: number,
  now: Date = new Date(),
): boolean {
  const date = parseIso(value);
  if (!date) return false;
  return now.getTime() - date.getTime() <= days * 24 * 60 * 60 * 1000;
}
