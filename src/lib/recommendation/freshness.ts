/**
 * Calendar-day freshness helpers for daily recommendations (R3).
 * Uses local calendar date (YYYY-MM-DD) so cached recommendations expire
 * automatically the next day without requiring a manual refresh.
 */

export function formatLocalDateKey(input: number | Date = Date.now()): string {
  const date = input instanceof Date ? input : new Date(input);
  if (typeof input === "number" && (!Number.isFinite(input) || input <= 0)) {
    return "";
  }
  const time = date.getTime();
  if (!Number.isFinite(time)) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isRecommendationCacheFresh(
  lastGeneratedAt: number,
  lastGeneratedDate?: string,
  now: number | Date = Date.now()
): boolean {
  const today = formatLocalDateKey(now);
  if (!today) return false;

  const trimmedDate = typeof lastGeneratedDate === "string" ? lastGeneratedDate.trim() : "";
  if (trimmedDate.length > 0) {
    return trimmedDate === today;
  }

  if (typeof lastGeneratedAt === "number" && lastGeneratedAt > 0) {
    return formatLocalDateKey(lastGeneratedAt) === today;
  }

  return false;
}
