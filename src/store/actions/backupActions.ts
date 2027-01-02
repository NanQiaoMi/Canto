/** 自动备份：到时间后，下次打开时做一份。设置还是存在原来的 schedules 里，格式不变 */
import { useBackupRestoreStore, type BackupSchedule } from "@/store/backupRestoreStore";
import { showToast } from "./uiActions";
import { showUndo } from "./undoActions";

const DAY = 86_400_000;
const GAP: Record<BackupSchedule["frequency"], number> = {
  daily: DAY,
  weekly: 7 * DAY,
  monthly: 30 * DAY,
};
/** 认得出哪些是自动做的：只清它们，自己动手做的一份不碰 */
const AUTO = "自动备份";

export async function runDueBackup(now = Date.now()): Promise<void> {
  const { schedules, createBackup, updateSchedule, deleteBackup, setIsBackingUp } =
    useBackupRestoreStore.getState();
  const due = schedules.find(
    ({ enabled, frequency, lastBackup = 0 }) => enabled && now - lastBackup >= GAP[frequency]
  );
  if (!due) return;
  try {
    const day = new Date(now).toLocaleDateString("zh-CN");
    await createBackup(due.backupType, `${AUTO} ${day}`, AUTO);
  } catch (error) {
    console.error("Scheduled backup failed:", error);
    setIsBackingUp(false);
    showToast("自动备份没做成，浏览器给的空间满了。去「备份恢复」删掉几份旧的", "error");
    return;
  }
  updateSchedule(due.id, { lastBackup: now });
  const mine = useBackupRestoreStore.getState().backups.filter((b) => b.description === AUTO);
  for (const { id } of mine.slice(0, -due.maxBackups)) deleteBackup(id);
}

/** 删掉一份备份，能撤销：连同里面的内容放回原来的位置 */
export function deleteBackupWithUndo(id: string): void {
  const { backups, deleteBackup } = useBackupRestoreStore.getState();
  const index = backups.findIndex((item) => item.id === id);
  if (index < 0) return;
  const key = `backup-data-${id}`;
  const body = localStorage.getItem(key);
  deleteBackup(id);
  showUndo(`已删除「${backups[index].name}」`, () => {
    try {
      if (body !== null) localStorage.setItem(key, body);
    } catch {
      showToast("没放回来，浏览器给的空间满了", "error");
      return;
    }
    useBackupRestoreStore.setState((state) => ({
      backups: state.backups.toSpliced(index, 0, backups[index]),
    }));
  });
}

/** 只留一条计划；frequency 是 null 就是关掉 */
export function setAutoBackup(frequency: BackupSchedule["frequency"] | null, keep: number): void {
  const { schedules } = useBackupRestoreStore.getState();
  const old = schedules.find(({ enabled }) => enabled) ?? schedules[0];
  const plan: BackupSchedule = {
    ...(old ?? { id: `schedule-${Date.now()}`, time: "02:00", backupType: "full" }),
    enabled: frequency !== null,
    frequency: frequency ?? old?.frequency ?? "weekly",
    maxBackups: keep,
  };
  useBackupRestoreStore.setState({ schedules: [plan] });
  void runDueBackup();
}
