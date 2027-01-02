/**
 * Storage degradation notifier (S1-3).
 *
 * Emits a DOM event for tests/other listeners so a quota failure is observable instead of
 * silently "working" in memory. Toast rendering is a UI concern: it is subscribed in
 * src/hooks/useStorageDegradedToast.ts (S6-12a) so this lib module stays free of store imports.
 */
export type StorageDegradedReason = "quota" | "unknown";

export interface StorageDegradedDetail {
  key: string;
  reason: StorageDegradedReason;
  degradedTo?: string;
  /** 存是存下了，但「接着放」少存了这么多首 */
  droppedSongs?: number;
}

export const STORAGE_DEGRADED_EVENT = "mimi:storage-degraded";
export const STORAGE_DEGRADED_TOAST = "浏览器给的空间满了，刚才的改动没存上。去「存储」清一清";
export const droppedSongsToast = (count: number): string =>
  `浏览器给的空间满了，「接着放」里离现在最远的 ${count} 首没存下，重新打开后会少。去「存储」清一清`;

export function reportStorageDegraded(detail: StorageDegradedDetail): void {
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    try {
      window.dispatchEvent(new CustomEvent(STORAGE_DEGRADED_EVENT, { detail }));
    } catch {
      // CustomEvent may be unavailable in non-DOM test environments; console still reports.
    }
  }
  console.warn(
    "[storage-degraded] key=" +
      detail.key +
      " reason=" +
      detail.reason +
      (detail.degradedTo ? " degradedTo=" + detail.degradedTo : "")
  );
}
