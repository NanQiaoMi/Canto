"use client";

import React, { useCallback, useMemo, useState } from "react";
import {
  SideSheet,
  SongRow,
  SwitchRow,
  Word,
  formatArtist,
  sheetStyles,
} from "@/components/paper/SideSheet";
import { usePanelBusy } from "@/components/shared/panelLifecycle";
import {
  generateHealthReport,
  HealthIssueGroup,
  useLibraryHealthStore,
} from "@/store/libraryHealthStore";
import { HealthIssueType } from "@/types/song";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { purgeInvalidSongs, evaluateSongIntegrity, PurgeReport } from "@/services/songPurgeService";
import {
  getLibraryHealthStatus,
  type LibraryHealthStatus,
} from "@/lib/library/libraryHealthActions";

interface LibraryHealthPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const issueLabels: Partial<Record<HealthIssueType, string>> = {
  missing_file: "找不到文件",
  duplicate: "重复的歌",
  low_quality: "时长不对",
  oversized_cover: "封面太大",
  missing_metadata: "缺歌名或歌手",
  missing_cover: "没有封面",
  missing_lyrics: "没有歌词",
};

const STATUS_COPY: Record<LibraryHealthStatus, string> = {
  empty: "曲库还是空的",
  ready: "还没检查过",
  healthy: "没有问题",
  issues: "有些歌要处理",
};

export const LibraryHealthPanel: React.FC<LibraryHealthPanelProps> = ({ isOpen, onClose }) => {
  const songs = usePlaylistStore(selectSongs);
  const [localScanning, setLocalScanning] = useState(false);
  const [isPurging, setIsPurging] = useState(false);
  usePanelBusy(isPurging);
  const [purgeFeedback, setPurgeFeedback] = useState<PurgeReport | null>(null);
  const [songsToPurgeConfirm, setSongsToPurgeConfirm] = useState<string[] | null>(null);

  const healthReport = useLibraryHealthStore((state) => state.healthReport);
  const autoScan = useLibraryHealthStore((state) => state.autoScan);
  const setHealthReport = useLibraryHealthStore((state) => state.setHealthReport);
  const setAutoScan = useLibraryHealthStore((state) => state.setAutoScan);
  const setScanning = useLibraryHealthStore((state) => state.setScanning);
  const setScanProgress = useLibraryHealthStore((state) => state.setScanProgress);
  const ignoreIssue = useLibraryHealthStore((state) => state.ignoreIssue);
  const clearIssues = useLibraryHealthStore((state) => state.clearIssues);
  const exportHealthReport = useLibraryHealthStore((state) => state.exportHealthReport);

  const songLookup = useMemo(
    () =>
      new Map(
        songs.map((song) => [song.id, `${song.title || "没有歌名"}，${formatArtist(song.artist)}`])
      ),
    [songs]
  );

  const issueGroups = useMemo(
    () => Object.values(healthReport?.issueGroups || {}),
    [healthReport?.issueGroups]
  );
  const totalIssues = healthReport?.issuesCount || 0;
  const hasScanned = Boolean(healthReport);

  // Identify all critical broken/invalid song IDs that should be purged
  const purgeableSongIds = useMemo(() => {
    const invalidIds = new Set<string>();
    songs.forEach((song) => {
      const evaluation = evaluateSongIntegrity(song);
      if (evaluation.isInvalid) {
        invalidIds.add(song.id);
      }
    });
    // Also include songs from missing_file group
    if (healthReport?.issueGroups.missing_file) {
      healthReport.issueGroups.missing_file.affectedSongIds.forEach((id) => invalidIds.add(id));
    }
    return Array.from(invalidIds);
  }, [songs, healthReport]);

  const status = getLibraryHealthStatus({ songsCount: songs.length, hasScanned, totalIssues });

  const startScan = useCallback(async () => {
    if (songs.length === 0) {
      setHealthReport(generateHealthReport([]));
      return;
    }

    setLocalScanning(true);
    setScanning(true);
    setScanProgress(25);
    await new Promise((resolve) => setTimeout(resolve, 250));
    setScanProgress(70);
    await new Promise((resolve) => setTimeout(resolve, 150));

    const report = generateHealthReport(songs);
    setScanProgress(100);
    setHealthReport(report);

    setLocalScanning(false);
    setScanning(false);
  }, [songs, setHealthReport, setScanProgress, setScanning]);

  const handleExecutePurge = useCallback(async (targetIds: string[]) => {
    if (targetIds.length === 0) return;
    setIsPurging(true);
    setSongsToPurgeConfirm(null);

    try {
      const report = await purgeInvalidSongs(targetIds);
      setPurgeFeedback(report);
      setTimeout(() => setPurgeFeedback(null), 5000);
    } catch (err) {
      console.error("Failed to purge songs:", err);
    } finally {
      setIsPurging(false);
    }
  }, []);

  const downloadReport = () => {
    const reportJson = exportHealthReport();
    if (!reportJson) return;

    const blob = new Blob([reportJson], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `library-health-${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="曲库体检"
      width={640}
      actions={
        <Word onClick={downloadReport} disabled={!healthReport}>
          导出报告
        </Word>
      }
    >
      {songsToPurgeConfirm ? (
        <div role="alertdialog" aria-label="确认删除" className={`${sheetStyles.body} pb-6 pt-6`}>
          <b className={`${sheetStyles.big} flex-none`}>
            从曲库里删掉 {songsToPurgeConfirm.length} 首？
          </b>
          <p className="mt-3">会一起去掉它们在歌单、接着放和封面里的记录，删掉后找不回来。</p>
          <div className="custom-scrollbar mt-4 min-h-0 overflow-y-auto border-y border-line py-2">
            {songsToPurgeConfirm.slice(0, 10).map((id) => (
              <p key={id} className="truncate py-1">
                {songLookup.get(id) || id}
              </p>
            ))}
            {songsToPurgeConfirm.length > 10 && (
              <p className="py-1 text-soft">还有 {songsToPurgeConfirm.length - 10} 首</p>
            )}
          </div>
          <div className={`${sheetStyles.acts} mt-5 flex-none items-center`}>
            <button
              type="button"
              onClick={() => handleExecutePurge(songsToPurgeConfirm)}
              disabled={isPurging}
              className={sheetStyles.solid}
            >
              确认删除
            </button>
            <Word onClick={() => setSongsToPurgeConfirm(null)}>先不删</Word>
          </div>
        </div>
      ) : (
        <div className={`${sheetStyles.body} custom-scrollbar pb-6`}>
          <section aria-label="体检结果" className={`${sheetStyles.now} mt-5 flex-wrap`}>
            <div className="min-w-0 flex-1 basis-56">
              <b className={sheetStyles.big}>{STATUS_COPY[status]}</b>
              <p className="mt-1">
                {status === "empty"
                  ? "先导入音乐，再来检查。"
                  : hasScanned
                    ? `${healthReport?.totalSongs ?? 0} 首歌里，${healthReport?.healthySongs ?? 0} 首没问题`
                    : `共 ${songs.length} 首。检查文件、歌名、封面、歌词、时长和重复`}
              </p>
            </div>
            {status !== "empty" && (
              <button
                type="button"
                onClick={() => void startScan()}
                disabled={localScanning}
                className={sheetStyles.solid}
              >
                {localScanning ? "正在检查" : hasScanned ? "再查一次" : "开始检查"}
              </button>
            )}
          </section>

          {purgeFeedback && (
            <p role="status" className={`${sheetStyles.notice} mt-5`}>
              已经删掉 {purgeFeedback.purgedCount} 首。
            </p>
          )}
          {purgeableSongIds.length > 0 && (
            <p className={sheetStyles.sub}>
              {purgeableSongIds.length} 首歌放不出来
              <Word onClick={() => setSongsToPurgeConfirm(purgeableSongIds)} disabled={isPurging}>
                全部删掉
              </Word>
            </p>
          )}

          {issueGroups.map((group) => (
            <IssueGroup
              key={group.type}
              group={group}
              songLookup={songLookup}
              onIgnore={ignoreIssue}
              onPurgeSong={(songId) => setSongsToPurgeConfirm([songId])}
            />
          ))}

          <div className="mt-7">
            <SwitchRow label="打开曲库时自动检查" checked={autoScan} onChange={setAutoScan} />
          </div>
          {totalIssues > 0 && (
            <p className={sheetStyles.sub}>
              清空只是不再列出来，歌不会动
              <Word onClick={clearIssues}>清空这份结果</Word>
            </p>
          )}
        </div>
      )}
    </SideSheet>
  );
};

function IssueGroup({
  group,
  songLookup,
  onIgnore,
  onPurgeSong,
}: {
  group: HealthIssueGroup;
  songLookup: Map<string, string>;
  onIgnore: (issueId: string) => void;
  onPurgeSong: (songId: string) => void;
}) {
  const isPurgeable = group.type === "missing_file" || group.type === "low_quality";

  return (
    <section>
      <h3 className={sheetStyles.group}>
        {issueLabels[group.type] || group.type}，{group.count} 首
      </h3>
      {group.issues.slice(0, 5).map((issue) => (
        <SongRow
          key={issue.id}
          noCover
          title={songLookup.get(issue.songId) || issue.songId}
          note={issue.suggestion}
          meta={
            <span className={sheetStyles.acts}>
              {isPurgeable && <Word onClick={() => onPurgeSong(issue.songId)}>删掉</Word>}
              {issue.actions.includes("ignore") && (
                <Word onClick={() => onIgnore(issue.id)}>不用管</Word>
              )}
            </span>
          }
        />
      ))}
      {group.issues.length > 5 && (
        <p className="py-2 text-soft">还有 {group.issues.length - 5} 首</p>
      )}
    </section>
  );
}
