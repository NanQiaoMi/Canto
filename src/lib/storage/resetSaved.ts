import { flushAllThrottledStorages } from "./throttledPersist";

const isBackup = (key: string) =>
  key === "backup-restore-store-v4" || key.startsWith("backup-data-");

/** 清空设置和各种记录。音乐文件在 IndexedDB 里，不动；备份也留着，后悔了能恢复 */
export function resetSaved(): void {
  // 先写完等着写的，免得离开页面时又写回来
  flushAllThrottledStorages();
  const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index));
  for (const key of keys) if (key && !isBackup(key)) localStorage.removeItem(key);
  sessionStorage.clear();
  window.location.reload();
}
