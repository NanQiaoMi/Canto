"use client";

import React, { useEffect, useRef, useState } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { FileDrop } from "@/components/paper/FileDrop";
import { ProgressLine, SideSheet, SongRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import { AutoBackupRows } from "./AutoBackupRows";
import { usePanelBusy } from "@/components/shared/panelLifecycle";
import {
  type BackupPreview,
  type BackupType,
  useBackupRestoreStore,
} from "@/store/backupRestoreStore";
import { KEPT_KEY } from "@/lib/library/keptSongs";
import { PLAYLISTS_KEY } from "@/lib/library/savedPlaylists";
import { deleteBackupWithUndo } from "@/store/actions/backupActions";
import { toast } from "@/store/actions/uiActions";
import type { RestoreReport, RestoreSkipReason } from "@/lib/storage/backupSchema";

interface BackupRestorePanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const TYPE_COPY: Record<BackupType, string> = {
  full: "全部",
  settings: "设置",
  playlists: "歌单",
  library: "曲库规则",
  lyrics: "歌词",
};
const TYPES = Object.entries(TYPE_COPY) as [BackupType, string][];
const TYPE_NOTES: Record<BackupType, string> = {
  full: "设置、歌单、收进曲库的歌、喜欢的歌、听歌统计和情绪标记",
  settings: "播放、画面和手势",
  playlists: "歌单、收进曲库的歌、接着放和每日推荐",
  library: "改名规则、扫描过滤和监控的文件夹",
  lyrics: "歌词和封面",
};

/** 备份里的每一份数据，用听歌的人看得懂的名字 */
const STORE_COPY: Record<string, string> = {
  "audio-effects-store-v2": "音效",
  "audio-processing-store-v5": "声音处理",
  mimi_audio_source_settings: "音源偏好",
  "audio-store-v4": "播放设置",
  "crossfade-store-v5": "交叉淡入",
  "dsd-processing-store-v5": "DSD 转换设置",
  "vibe-emotion-store-v2": "情绪标记",
  "eq-store": "均衡器",
  "favorites-store": "喜欢的歌",
  "fingerprint-store-v5": "指纹扫描设置",
  "format-conversion-store-v5": "格式转换设置",
  "mimi-gesture-settings-v1": "手势设置",
  "gesture-store": "旧版手势设置",
  "hires-store-v5": "高清音频设置",
  "keyboard-shortcuts-store-v1": "键盘快捷键",
  "mimi-knowledge-storage-v3": "歌曲知识",
  "library-health-store-v5": "整理曲库",
  "library-manager-store-v4": "曲库规则",
  "mimi-liner-notes-store": "歌曲笔记",
  "journal-store-v1": "听歌日记",
  "lyrics-cover-store-v4": "歌词和封面",
  "lyric-settings-storage": "歌词设置",
  "lyrics-search-storage": "歌词搜索",
  "metadata-editor-store-v5": "歌曲信息修改",
  "performance-v8-store": "画面流畅度",
  "player-skin-store-v1": "播放器外观",
  "player-store": "播放状态",
  [PLAYLISTS_KEY]: "歌单",
  [KEPT_KEY]: "收进曲库的网上的歌",
  "playlist-group-store-v1": "歌单分组",
  "playlist-store": "旧版歌单",
  "professional-mode-store-v5": "以前的专业工具开关",
  "queue-store-v5": "接着放和听歌记录",
  "recommendation-storage": "每日推荐",
  "sleep-timer-store": "旧版睡眠定时",
  "smart-playlist-store-v4": "智能歌单",
  "spectrum-store-v5": "频谱设置",
  "stats-achievements-store-v4": "听歌统计和成就",
  "track-cutting-store-v5": "整轨切割",
  "ui-store-v2": "界面设置",
  "visual-settings-v4": "画面设置",
};
const storeName = (key: string) => STORE_COPY[key] ?? key;
const formatDate = (time: number) => new Date(time).toLocaleString("zh-CN");

function formatSkipReason(reason: RestoreSkipReason): string {
  if (reason === "missing") return "备份里没有";
  if (reason === "corrupt") return "数据坏了";
  return "旧版本的内容";
}

/** 备份恢复：做一份、自动做、已有的、从文件恢复，都在一页上 */
export const BackupRestorePanel: React.FC<BackupRestorePanelProps> = ({ isOpen, onClose }) => {
  const backups = useBackupRestoreStore((state) => state.backups);
  const isBackingUp = useBackupRestoreStore((state) => state.isBackingUp);
  const backupProgress = useBackupRestoreStore((state) => state.backupProgress);
  const isRestoring = useBackupRestoreStore((state) => state.isRestoring);
  const restoreProgress = useBackupRestoreStore((state) => state.restoreProgress);
  const restoreError = useBackupRestoreStore((state) => state.restoreError);
  const restoreReport = useBackupRestoreStore((state) => state.restoreReport);
  const createBackup = useBackupRestoreStore((state) => state.createBackup);
  const setIsBackingUp = useBackupRestoreStore((state) => state.setIsBackingUp);
  const downloadBackup = useBackupRestoreStore((state) => state.downloadBackup);
  const restoreBackup = useBackupRestoreStore((state) => state.restoreBackup);
  const uploadBackup = useBackupRestoreStore((state) => state.uploadBackup);
  const getBackupPreview = useBackupRestoreStore((state) => state.getBackupPreview);
  const pruneOrphanBackupBodies = useBackupRestoreStore((state) => state.pruneOrphanBackupBodies);
  usePanelBusy(isBackingUp || isRestoring);

  const [type, setType] = useState<BackupType>("full");
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const isBusy = isBackingUp || isRestoring;
  const newestFirst = [...backups].reverse();
  const isOpened = backups.some(({ id }) => id === openedId);

  // S1-2b: one-time cleanup of orphan backup bodies on panel mount.
  useEffect(() => {
    pruneOrphanBackupBodies();
  }, [pruneOrphanBackupBodies]);

  // 从最下面选了文件，或者恢复完了，结果在上面：带人过去看
  useEffect(() => {
    if (isOpened) previewRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [isOpened, openedId]);
  useEffect(() => {
    if (restoreReport || restoreError) resultRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [restoreReport, restoreError]);

  const backUp = async () => {
    try {
      await createBackup(type);
      toast.success("备份好了，记得下载一份");
    } catch (error) {
      console.error("Backup failed:", error);
      setIsBackingUp(false);
      toast.error("没备份成，浏览器可能没地方存了。先下载旧备份再删掉它们");
    }
  };

  const readFile = async (file: File) => {
    setFileError(null);
    try {
      setOpenedId((await uploadBackup(file)).id);
    } catch (error) {
      setFileError(
        error instanceof DOMException
          ? `「${file.name}」存不下，浏览器给的空间满了。先删掉几份旧备份再试`
          : `「${file.name}」不是 Canto 的备份，或者是更新的版本做的。选当时下载的那个 .json 文件`
      );
    }
  };

  const restore = async (id: string) => {
    try {
      await restoreBackup(id);
      setOpenedId(null);
    } catch (error) {
      console.error("Restore failed:", error);
      useBackupRestoreStore.setState({ isRestoring: false, restoreError: "没恢复成，再试一次" });
    }
  };

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="备份恢复" width={640}>
      <div className={`${sheetStyles.body} custom-scrollbar pb-6`}>
        <p className={sheetStyles.sub}>
          备份先存在这个浏览器里，记得下载一份放到别处。里面没有音乐文件、平台账号、AI
          密钥和对话，也没有音源脚本。
        </p>

        <h3 className={sheetStyles.group}>做一份备份</h3>
        <TextTabs label="备份什么" value={type} options={TYPES} onChange={setType} />
        <div className="mt-2 flex flex-none flex-wrap items-center justify-between gap-x-6 gap-y-3 pb-4">
          <p className="min-w-0 flex-1 basis-56 text-soft">{TYPE_NOTES[type]}</p>
          {/* 打开了一份备份时，要按的是「确认恢复」 */}
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void backUp()}
            className={isOpened ? sheetStyles.word : sheetStyles.solid}
          >
            现在备份
          </button>
        </div>
        {isBackingUp && <ProgressLine label="正在备份" percent={backupProgress} />}
        {/* 整页是竖排的弹性盒子，不包一层会被压扁，和下一段叠在一起 */}
        <div className="flex-none">
          <AutoBackupRows />
        </div>

        <h3 className={sheetStyles.group}>已有的备份</h3>
        <div ref={resultRef} className="flex-none">
          {isRestoring && <ProgressLine label="正在恢复" percent={restoreProgress} />}
          {restoreError && (
            <p role="alert" className={`${sheetStyles.notice} mb-4 text-danger`}>
              {restoreError}
            </p>
          )}
          {restoreReport && <RestoreResult report={restoreReport} />}
        </div>
        {backups.length === 0 && <p className="pb-2 text-soft">还没有。做好的会列在这里。</p>}
        {newestFirst.map((backup) => {
          const isShown = backup.id === openedId;
          return (
            <React.Fragment key={backup.id}>
              <SongRow
                noCover
                title={backup.name}
                note={`${formatDate(backup.createdAt)}，${TYPE_COPY[backup.type] ?? backup.type}`}
                current={isShown}
                meta={
                  <span className={sheetStyles.acts}>
                    <Word
                      aria-label={`恢复${backup.name}`}
                      aria-expanded={isShown}
                      disabled={isRestoring}
                      onClick={() => setOpenedId(isShown ? null : backup.id)}
                    >
                      恢复
                    </Word>
                    <Word
                      aria-label={`下载${backup.name}`}
                      onClick={() => downloadBackup(backup.id)}
                    >
                      下载
                    </Word>
                    <Word
                      aria-label={`删除${backup.name}`}
                      disabled={isRestoring}
                      onClick={() => deleteBackupWithUndo(backup.id)}
                    >
                      删除
                    </Word>
                  </span>
                }
              />
              {isShown && (
                <div ref={previewRef} className="flex-none">
                  <Preview
                    preview={getBackupPreview(backup.id)}
                    isRestoring={isRestoring}
                    onRestore={() => void restore(backup.id)}
                  />
                </div>
              )}
            </React.Fragment>
          );
        })}

        <h3 className={sheetStyles.group}>从文件恢复</h3>
        <FileDrop
          title="以前下载的备份"
          files=".json 文件"
          note="先给你看里面有什么，再决定恢不恢复。"
          accept=".json"
          label="选择备份文件"
          disabled={isBusy}
          onFile={(file) => void readFile(file)}
        />
        {fileError && (
          <p role="alert" className={`${sheetStyles.notice} mt-4 text-danger`}>
            {fileError}
          </p>
        )}
      </div>
    </SideSheet>
  );
};

/** 恢复之前先看里面有什么 */
function Preview({
  preview,
  isRestoring,
  onRestore,
}: {
  preview: BackupPreview | null;
  isRestoring: boolean;
  onRestore: () => void;
}) {
  if (!preview) return null;
  const unsupported = preview.unsupportedStores ?? [];
  const restorable = (preview.includedStores ?? []).filter((key) => !unsupported.includes(key));
  return (
    <div className={`${sheetStyles.now} flex-wrap`}>
      <div className="min-w-0 flex-1 basis-64">
        <b className={sheetStyles.big}>
          {preview.canRestore ? "会换成备份里的内容" : "这份备份不能用"}
        </b>
        <p className="mt-2">
          {preview.canRestore ? restorable.map(storeName).join("、") : preview.error}
        </p>
        {unsupported.length > 0 && (
          <p className="mt-2">这些旧版本的内容不会恢复：{unsupported.map(storeName).join("、")}</p>
        )}
      </div>
      <button
        type="button"
        onClick={onRestore}
        disabled={isRestoring || !preview.canRestore}
        className={sheetStyles.solid}
      >
        确认恢复
      </button>
    </div>
  );
}

function RestoreResult({ report }: { report: RestoreReport }) {
  const lines = [
    ...report.skipped.map(({ key, reason }) => ({
      key,
      text: `${storeName(key)}：没有恢复，${formatSkipReason(reason)}`,
    })),
    ...report.failed.map(({ key, reason }) => ({
      key,
      text: `${storeName(key)}：恢复失败，${reason}`,
    })),
  ];
  return (
    <div role="status" className={`${sheetStyles.notice} mb-4`}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <b className="text-[18px]">
          已恢复 {report.restored.length} 项
          {report.skipped.length > 0 ? `，${report.skipped.length} 项未恢复` : ""}
          {report.failed.length > 0 ? `，${report.failed.length} 项失败` : ""}
        </b>
        <Word onClick={() => window.location.reload()}>立即刷新</Word>
      </div>
      <p className="text-soft">有些内容要刷新页面才会变过来。</p>
      {lines.map(({ key, text }) => (
        <p key={key} className="mt-1">
          {text}
        </p>
      ))}
    </div>
  );
}
