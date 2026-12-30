import { beforeEach, describe, expect, it } from "vitest";
import { readSavedPlaylists, writeSavedPlaylists } from "@/lib/library/savedPlaylists";
import { useBackupRestoreStore } from "@/store/backupRestoreStore";
import { useToastStore } from "@/store/toastStore";
import { deleteBackupWithUndo, runDueBackup, setAutoBackup } from "./backupActions";

const DAY = 86_400_000;
const store = () => useBackupRestoreStore.getState();
const names = () => store().backups.map(({ name }) => name);

beforeEach(() => {
  localStorage.clear();
  useBackupRestoreStore.setState({ backups: [], schedules: [] });
});

describe("删除备份", () => {
  it("撤销后连内容一起回到原来的位置", async () => {
    for (const name of ["一", "二", "三"]) await store().createBackup("settings", name);
    const { id } = store().backups[1];
    const body = localStorage.getItem(`backup-data-${id}`);
    expect(body).toBeTruthy();
    deleteBackupWithUndo(id);
    expect(names()).toEqual(["一", "三"]);
    expect(localStorage.getItem(`backup-data-${id}`)).toBeNull();
    useToastStore.getState().toasts.at(-1)!.action!.run();
    expect(names()).toEqual(["一", "二", "三"]);
    expect(localStorage.getItem(`backup-data-${id}`)).toBe(body);
  });
});

describe("自动备份", () => {
  it("没开就不做；到期才做；只清自动做的旧备份", async () => {
    await runDueBackup();
    expect(names()).toEqual([]);

    await store().createBackup("full", "我自己做的");
    useBackupRestoreStore.setState({
      schedules: [
        { id: "s", enabled: true, frequency: "daily", time: "", maxBackups: 2, backupType: "full" },
      ],
    });
    const start = Date.now();
    for (const day of [0, 0.5, 1, 2, 3]) await runDueBackup(start + day * DAY);
    expect(names()).toHaveLength(3);
    expect(names()[0]).toBe("我自己做的");
    expect(store().schedules[0].lastBackup).toBe(start + 3 * DAY);
  });

  it("改频率只留一条计划，关掉后不再做", async () => {
    setAutoBackup("weekly", 5);
    setAutoBackup("daily", 3);
    expect(store().schedules).toMatchObject([{ enabled: true, frequency: "daily", maxBackups: 3 }]);
    setAutoBackup(null, 3);
    expect(store().schedules).toMatchObject([{ enabled: false }]);
  });

  it("备份里有歌单页的歌单，恢复得回来", async () => {
    writeSavedPlaylists([{ id: "p", title: "晚上", songs: [] }]);
    const { id } = await store().createBackup("full");
    writeSavedPlaylists([]);
    await store().restoreBackup(id);
    expect(readSavedPlaylists()).toMatchObject([{ id: "p", title: "晚上" }]);
    expect(store().restoreError).toBeNull();
  });
});
