"use client";

import React, { useCallback, useEffect, useState } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { ProgressLine, SideSheet, SongRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import { usePanelBusy } from "@/components/shared/panelLifecycle";
import {
  BackupItem,
  BackupPreview,
  BackupSchedule,
  BackupType,
  useBackupRestoreStore,
} from "@/store/backupRestoreStore";
import { toast } from "@/store/actions/uiActions";
import type { RestoreReport, RestoreSkipReason } from "@/lib/storage/backupSchema";

interface BackupRestorePanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const TABS = [
  ["backup", "备份"],
  ["restore", "恢复"],
  ["history", "已有的备份"],
  ["schedule", "自动备份"],
] as const;

type TabId = (typeof TABS)[number][0];

const TYPE_COPY: Record<BackupType, string> = {
  full: "全部",
  settings: "设置",
  playlists: "歌单",
  library: "曲库规则",
  lyrics: "歌词",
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
  "library-health-store-v5": "曲库体检",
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
  "playlist-group-store-v1": "歌单",
  "playlist-store": "旧版歌单",
  "professional-mode-store-v5": "专业工具",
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

export const BackupRestorePanel: React.FC<BackupRestorePanelProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<TabId>("backup");

  // One selector per field (no-whole-store rule; S6-10), including the S1-2 additions.
  const backups = useBackupRestoreStore((state) => state.backups);
  const isBackingUp = useBackupRestoreStore((state) => state.isBackingUp);
  const backupProgress = useBackupRestoreStore((state) => state.backupProgress);
  const isRestoring = useBackupRestoreStore((state) => state.isRestoring);
  const restoreProgress = useBackupRestoreStore((state) => state.restoreProgress);
  usePanelBusy(isBackingUp || isRestoring);
  const restoreError = useBackupRestoreStore((state) => state.restoreError);
  const restoreReport = useBackupRestoreStore((state) => state.restoreReport);
  const schedules = useBackupRestoreStore((state) => state.schedules);
  const createBackup = useBackupRestoreStore((state) => state.createBackup);
  const downloadBackup = useBackupRestoreStore((state) => state.downloadBackup);
  const deleteBackup = useBackupRestoreStore((state) => state.deleteBackup);
  const restoreBackup = useBackupRestoreStore((state) => state.restoreBackup);
  const uploadBackup = useBackupRestoreStore((state) => state.uploadBackup);
  const addSchedule = useBackupRestoreStore((state) => state.addSchedule);
  const getBackupPreview = useBackupRestoreStore((state) => state.getBackupPreview);
  const pruneOrphanBackupBodies = useBackupRestoreStore((state) => state.pruneOrphanBackupBodies);

  // S1-2b: one-time cleanup of orphan backup bodies on panel mount.
  useEffect(() => {
    pruneOrphanBackupBodies();
  }, [pruneOrphanBackupBodies]);

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="备份恢复" width={640}>
      <div className="mt-4 shrink-0">
        <TextTabs label="备份恢复" value={activeTab} options={TABS} onChange={setActiveTab} />
      </div>
      <div className={`${sheetStyles.body} custom-scrollbar pb-6`}>
        {activeTab === "backup" && (
          <BackupTab
            isBackingUp={isBackingUp}
            backupProgress={backupProgress}
            onCreateBackup={createBackup}
          />
        )}

        {activeTab === "history" && (
          <BackupHistoryTab backups={backups} onDownload={downloadBackup} onDelete={deleteBackup} />
        )}

        {activeTab === "schedule" && (
          <ScheduleTab schedules={schedules} onAddSchedule={addSchedule} />
        )}

        {activeTab === "restore" && (
          <RestoreTab
            isRestoring={isRestoring}
            restoreProgress={restoreProgress}
            backups={backups}
            onRestore={restoreBackup}
            onUploadBackup={uploadBackup}
            getBackupPreview={getBackupPreview}
            restoreError={restoreError}
            restoreReport={restoreReport}
          />
        )}
      </div>
    </SideSheet>
  );
};

function BackupTab({
  isBackingUp,
  backupProgress,
  onCreateBackup,
}: {
  isBackingUp: boolean;
  backupProgress: number;
  onCreateBackup: (type: BackupType, name?: string, description?: string) => Promise<BackupItem>;
}) {
  const backupTypes: { id: BackupType; name: string; desc: string }[] = [
    { id: "full", name: "全部", desc: "设置、歌单、喜欢的歌、听歌统计和情绪标记" },
    { id: "settings", name: "只备份设置", desc: "播放、画面和手势" },
    { id: "playlists", name: "只备份歌单", desc: "歌单、接着放和每日推荐" },
    { id: "library", name: "只备份曲库规则", desc: "改名规则、扫描过滤和监控的文件夹" },
    { id: "lyrics", name: "只备份歌词", desc: "歌词和封面" },
  ];

  const setIsBackingUp = useBackupRestoreStore((state) => state.setIsBackingUp);

  const handleCreateBackup = async (type: BackupType) => {
    try {
      await onCreateBackup(type);
    } catch (error) {
      console.error("Backup failed:", error);
      setIsBackingUp(false);
      toast.error("没备份成，浏览器可能没地方存了。先下载旧备份再删掉它们");
    }
  };

  return (
    <>
      <p className={sheetStyles.sub}>
        备份先存在这个浏览器里，记得下载一份放到别处。里面没有音乐文件、平台账号、AI
        密钥和对话，也没有音源脚本。
      </p>
      <div className="mt-3">
        {backupTypes.map((type) => (
          <SongRow
            key={type.id}
            noCover
            title={type.name}
            note={type.desc}
            meta={<Word disabled={isBackingUp}>备份</Word>}
            onClick={isBackingUp ? undefined : () => void handleCreateBackup(type.id)}
          />
        ))}
      </div>
      {isBackingUp && <ProgressLine label="正在备份" percent={backupProgress} />}
    </>
  );
}

function BackupHistoryTab({
  backups,
  onDownload,
  onDelete,
}: {
  backups: BackupItem[];
  onDownload: (backupId: string) => void;
  onDelete: (backupId: string) => void;
}) {
  if (backups.length === 0) {
    return <p className="py-6 text-soft">还没有备份。到「备份」里做一份，就会出现在这里。</p>;
  }

  return (
    <div className="pt-3">
      {backups.map((backup) => (
        <SongRow
          key={backup.id}
          noCover
          title={backup.name}
          note={`${formatDate(backup.createdAt)}，${TYPE_COPY[backup.type] ?? backup.type}`}
          meta={
            <span className={sheetStyles.acts}>
              <Word onClick={() => onDownload(backup.id)}>下载</Word>
              <Word onClick={() => onDelete(backup.id)}>删除</Word>
            </span>
          }
        />
      ))}
    </div>
  );
}

function ScheduleTab({
  schedules,
  onAddSchedule,
}: {
  schedules: BackupSchedule[];
  onAddSchedule: (schedule: Omit<BackupSchedule, "id">) => void;
}) {
  const scheduleOptions = [
    { id: "daily" as const, name: "每天", desc: "每天自动做一份全部备份" },
    { id: "weekly" as const, name: "每周", desc: "每周自动做一份全部备份" },
    { id: "monthly" as const, name: "每月", desc: "每月自动做一份全部备份" },
  ];

  return (
    <>
      <p className={sheetStyles.sub}>
        选一个频率，只留最近 10 份。自动备份也存在这个浏览器里，重要的记得下载。
      </p>
      <div className="mt-3">
        {scheduleOptions.map((option) => (
          <SongRow
            key={option.id}
            noCover
            title={option.name}
            note={option.desc}
            meta={<Word>加上</Word>}
            onClick={() =>
              onAddSchedule({
                enabled: true,
                frequency: option.id,
                time: "02:00",
                maxBackups: 10,
                backupType: "full",
              })
            }
          />
        ))}
      </div>
      <h3 className={sheetStyles.group}>已经设好的</h3>
      {schedules.length === 0 ? (
        <p className="text-soft">还没有。</p>
      ) : (
        schedules.map((schedule) => (
          <p key={schedule.id} className="py-1">
            {scheduleOptions.find((option) => option.id === schedule.frequency)?.name ??
              schedule.frequency}
            ，{schedule.enabled ? "开着" : "已关掉"}
          </p>
        ))
      )}
    </>
  );
}

function formatSkipReason(reason: RestoreSkipReason): string {
  if (reason === "missing") return "备份里没有";
  if (reason === "corrupt") return "数据坏了";
  return "旧版本的内容";
}

function RestoreTab({
  isRestoring,
  restoreProgress,
  backups,
  onRestore,
  onUploadBackup,
  getBackupPreview,
  restoreError,
  restoreReport,
}: {
  isRestoring: boolean;
  restoreProgress: number;
  backups: BackupItem[];
  onRestore: (backupId: string) => Promise<void>;
  onUploadBackup: (file: File) => Promise<BackupItem>;
  getBackupPreview: (backupId: string) => BackupPreview | null;
  restoreError: string | null;
  restoreReport: RestoreReport | null;
}) {
  const [isDragging, setIsDragging] = useState(false);
  const [selectedBackupId, setSelectedBackupId] = useState<string | null>(null);
  const selectedPreview = selectedBackupId ? getBackupPreview(selectedBackupId) : null;
  const unsupportedStores = selectedPreview?.unsupportedStores ?? [];
  const restorable = (selectedPreview?.includedStores ?? []).filter(
    (key) => !unsupportedStores.includes(key)
  );

  const handleFileDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files[0];
      if (file && file.name.endsWith(".json")) {
        void onUploadBackup(file);
      }
    },
    [onUploadBackup]
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        void onUploadBackup(file);
      }
    },
    [onUploadBackup]
  );

  const handleRestore = async (backupId: string) => {
    try {
      await onRestore(backupId);
    } catch (error) {
      console.error("Restore failed:", error);
    }
  };

  return (
    <>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleFileDrop}
        className={`relative mt-5 flex flex-none flex-wrap items-center justify-between gap-4 border-2 border-dashed p-5 focus-within:border-spot ${
          isDragging ? "border-spot" : "border-ink/40"
        }`}
      >
        <div>
          <b className={sheetStyles.name}>用备份文件恢复</b>
          <span className="text-soft">把 .json 备份文件拖到这里，或者点一下来选</span>
        </div>
        <span className={sheetStyles.solid}>选择文件</span>
        <input
          type="file"
          accept=".json"
          aria-label="选择备份文件"
          onChange={handleFileSelect}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          disabled={isRestoring}
        />
      </div>

      {isRestoring && <ProgressLine label="正在恢复" percent={restoreProgress} />}
      {restoreError && (
        <p role="alert" className={`${sheetStyles.notice} mt-5 text-danger`}>
          {restoreError}
        </p>
      )}
      {restoreReport && (
        <div role="status" className={`${sheetStyles.notice} mt-5`}>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <b className="text-[18px]">
              已恢复 {restoreReport.restored.length} 项
              {restoreReport.skipped.length > 0 ? `，${restoreReport.skipped.length} 项未恢复` : ""}
              {restoreReport.failed.length > 0 ? `，${restoreReport.failed.length} 项失败` : ""}
            </b>
            <Word onClick={() => window.location.reload()}>立即刷新</Word>
          </div>
          <p className="text-soft">有些内容要刷新页面才会变过来。</p>
          {[
            ...restoreReport.skipped.map((item) => ({
              key: item.key,
              text: `${storeName(item.key)}：没有恢复，${formatSkipReason(item.reason)}`,
            })),
            ...restoreReport.failed.map((item) => ({
              key: item.key,
              text: `${storeName(item.key)}：恢复失败，${item.reason}`,
            })),
          ].map((item) => (
            <p key={item.key} className="mt-1">
              {item.text}
            </p>
          ))}
        </div>
      )}

      {selectedPreview && selectedBackupId && (
        <div className={`${sheetStyles.now} mt-5 flex-wrap`}>
          <div className="min-w-0 flex-1 basis-64">
            <b className={sheetStyles.big}>
              {selectedPreview.canRestore ? "会换成备份里的内容" : "这份备份不能用"}
            </b>
            <p className="mt-2">
              {selectedPreview.canRestore
                ? restorable.map(storeName).join("、")
                : selectedPreview.error}
            </p>
            {unsupportedStores.length > 0 && (
              <p className="mt-2">
                这些旧版本的内容不会恢复：{unsupportedStores.map(storeName).join("、")}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void handleRestore(selectedBackupId)}
            disabled={isRestoring || !selectedPreview.canRestore}
            className={sheetStyles.solid}
          >
            确认恢复
          </button>
        </div>
      )}

      {backups.length > 0 && (
        <>
          <h3 className={sheetStyles.group}>用已有的备份恢复</h3>
          {backups.slice(0, 5).map((backup) => (
            <SongRow
              key={backup.id}
              noCover
              title={backup.name}
              note={formatDate(backup.createdAt)}
              current={backup.id === selectedBackupId}
              meta={<Word disabled={isRestoring}>看看里面有什么</Word>}
              onClick={isRestoring ? undefined : () => setSelectedBackupId(backup.id)}
            />
          ))}
        </>
      )}
    </>
  );
}
