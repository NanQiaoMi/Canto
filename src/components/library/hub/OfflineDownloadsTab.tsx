"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { formatArtist } from "@/lib/library/artistName";
import { Search } from "lucide-react";
import { AskFirst } from "@/components/paper/AskFirst";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { Word } from "@/components/paper/SideSheet";
import { Waiting } from "@/components/paper/Waiting";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { useGradualCount } from "@/hooks/useGradualCount";
import { audioKindOf } from "@/lib/audio/audioKind";
import type { SongMenuItem } from "@/lib/songMenu/songMenu";
import { deleteDownload, deleteDownloads } from "@/store/actions/downloadActions";
import { showToast } from "@/store/actions/uiActions";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { useQueueStore } from "@/store/queueStore";
import { useOfflineDownloadStore, type DownloadTask } from "@/store/useOfflineDownloadStore";
import { formatStorageBytes } from "@/store/useStorageAnalyticsStore";
import type { Song } from "@/types/song";
import { LibrarySongRow } from "./LibrarySongRow";
import online from "./Online.module.css";
import { SettingLine } from "./SettingLine";
import styles from "./Storage.module.css";
import { TextTabs } from "./TextTabs";

const LIMITS = [
  ["1", "1 首"],
  ["2", "2 首"],
  ["3", "3 首"],
  ["4", "4 首"],
  ["5", "5 首"],
] as const;

type Record = ReturnType<typeof useOfflineDownloadStore.getState>["offlineRecords"][number];

/** 真实的格式和码率：看文件开头、用大小除以时长，不是下载时选的那个音质 */
function describe({ fileData, fileSize, duration, isPinned }: Record): string {
  const kind = audioKindOf(fileData);
  const kbps = duration > 0 ? Math.round((fileSize * 8) / duration / 1000) : 0;
  return [
    kind && kind.name + (kbps > 0 ? ` ${kbps} kbps` : ""),
    formatStorageBytes(fileSize),
    isPinned && "清空时留着",
  ]
    .filter(Boolean)
    .join("，");
}

const toSong = (record: Record): Song => ({
  id: record.songId,
  title: record.title,
  artist: record.artist,
  album: record.album,
  duration: record.duration,
  cover: record.cover,
  lyrics: record.lyrics,
  translationLyrics: record.translationLyrics,
  audioUrl: `offline://${record.songId}`,
  source: record.source || "offline",
});

function stateOf({ status, progress, speedFormatted, error }: DownloadTask): string {
  const percent = `${Math.round(progress)}%`;
  if (status === "downloading") return `${percent}，${speedFormatted}`;
  if (status === "paused") return progress > 0 ? `停在 ${percent}` : "停着";
  if (status === "error") return `没下成：${error || "不知道为什么，再试一次"}`;
  return "排着队";
}

function Task({ task }: { task: DownloadTask }) {
  const pause = useOfflineDownloadStore((state) => state.pauseDownload);
  const resume = useOfflineDownloadStore((state) => state.resumeDownload);
  const cancel = useOfflineDownloadStore((state) => state.cancelDownload);
  const { id, song, status, progress } = task;
  const isGoing = status === "downloading" || status === "pending";
  return (
    <li className={styles.task} data-state={status}>
      <span className={styles.cover}>
        <CoverImage src={song.cover} alt="" fill size="sm" sizes="52px" className="object-cover" />
      </span>
      <div>
        <b title={song.title}>{song.title}</b>
        <p>
          {formatArtist(song.artist)}，{stateOf(task)}
        </p>
      </div>
      <span className={styles.words}>
        <Word
          aria-label={`${isGoing ? "停一下" : "继续"}《${song.title}》`}
          onClick={() => (isGoing ? pause : resume)(id)}
        >
          {isGoing ? "停一下" : status === "error" ? "再试" : "继续"}
        </Word>
        <Word aria-label={`不下了《${song.title}》`} onClick={() => cancel(id)}>
          不下了
        </Word>
      </span>
      <div
        role="progressbar"
        aria-label={`${song.title} 的下载进度`}
        aria-valuenow={Math.round(progress)}
        aria-valuemin={0}
        aria-valuemax={100}
        className={styles.bar}
      >
        <i style={{ width: `${progress}%` }} />
      </div>
    </li>
  );
}

export function OfflineDownloadsTab() {
  const tasks = useOfflineDownloadStore((state) => state.tasks);
  const speed = useOfflineDownloadStore((state) => state.totalSpeedFormatted);
  const limit = useOfflineDownloadStore((state) => state.concurrencyLimit);
  const setLimit = useOfflineDownloadStore((state) => state.setConcurrency);
  const records = useOfflineDownloadStore((state) => state.offlineRecords);
  const isLoading = useOfflineDownloadStore((state) => state.isLoadingRecords);
  const pauseAll = useOfflineDownloadStore((state) => state.pauseAll);
  const resumeAll = useOfflineDownloadStore((state) => state.resumeAll);
  const clearCompleted = useOfflineDownloadStore((state) => state.clearCompleted);
  const clearStopped = useOfflineDownloadStore((state) => state.clearFailedOrPausedTasks);
  const clearAllTasks = useOfflineDownloadStore((state) => state.clearAllTasks);
  const loadRecords = useOfflineDownloadStore((state) => state.loadOfflineRecords);
  const togglePin = useOfflineDownloadStore((state) => state.togglePinSong);
  const exportSong = useOfflineDownloadStore((state) => state.exportSongAsFile);
  const playQueue = useAudioStore((state) => state.playQueue);
  const insertNext = useQueueStore((state) => state.insertNext);
  const currentSongId = usePlayerStore((state) => state.currentSong?.id);
  const [query, setQuery] = useState("");

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const list = Object.values(tasks).sort((a, b) => a.addedAt - b.addedAt);
  const waiting = list.filter(({ status }) => status !== "completed");
  const finished = list.length - waiting.length;
  const downloading = waiting.filter(({ status }) => status === "downloading").length;
  const isGoing = waiting.some(({ status }) => status === "downloading" || status === "pending");
  const hasStopped = waiting.some(({ status }) => status === "paused" || status === "error");
  const taskCount = useGradualCount(waiting.length);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? records.filter(({ title, artist, album }) =>
          [title, artist, album].some((text) => text?.toLowerCase().includes(q))
        )
      : records;
  }, [records, query]);
  const songs = useMemo(() => visible.map(toSong), [visible]);
  const byId = useMemo(() => new Map(records.map((item) => [item.songId, item])), [records]);
  const notes = useMemo(() => visible.map(describe), [visible]);
  const rowCount = useGradualCount(songs.length);
  const loose = records.filter(({ isPinned }) => !isPinned);
  const pinned = records.length - loose.length;
  const bytes = loose.reduce((sum, { fileSize }) => sum + fileSize, 0);

  const play = useCallback((index: number) => playQueue(songs, index), [playQueue, songs]);
  const queueNext = useCallback(
    (song: Song) => {
      insertNext(song);
      showToast(`下一首放《${song.title}》`, "success");
    },
    [insertNext]
  );
  const remove = useCallback(
    (song: Song) => {
      const record = byId.get(song.id);
      if (record) void deleteDownload(record);
    },
    [byId]
  );
  const moreItems = useCallback(
    (song: Song): SongMenuItem[] => [
      {
        label: "存成文件",
        run: () =>
          void exportSong(song).then((ok) =>
            ok
              ? showToast(`《${song.title}》存到浏览器的下载文件夹了`, "success")
              : showToast("没存成，再试一次", "error")
          ),
      },
      {
        label: byId.get(song.id)?.isPinned ? "清空时不用留着" : "清空时留着",
        run: () => void togglePin(song.id),
      },
    ],
    [byId, exportSong, togglePin]
  );

  return (
    <div>
      <SettingLine title="同时下几首" note="网速慢时选少一点，每首反而快些">
        <TextTabs
          label="同时下几首"
          value={String(limit) as (typeof LIMITS)[number][0]}
          options={LIMITS}
          onChange={(value) => setLimit(Number(value))}
        />
      </SettingLine>

      {list.length > 0 && (
        <section className={styles.block}>
          <h2 className={styles.head}>
            {waiting.length > 0 ? `还有 ${waiting.length} 首没下完` : "都下好了"}
          </h2>
          <p className={styles.soft} role="status">
            {listedState(downloading, speed, finished)}
          </p>
          <div className={online.tools}>
            {hasStopped && <Word onClick={resumeAll}>全部继续</Word>}
            {isGoing && <Word onClick={pauseAll}>全部停一下</Word>}
            {finished > 0 && <Word onClick={clearCompleted}>收起下好的</Word>}
            {hasStopped && <Word onClick={clearStopped}>去掉停着和没下成的</Word>}
            {waiting.length > 0 && (
              <AskFirst
                label="全都不下了"
                question={`${waiting.length} 首都不下了，下到一半的也不留。已经下好的不受影响。`}
                yes="都不下了"
                onYes={clearAllTasks}
              />
            )}
          </div>
          <ul>
            {waiting.slice(0, taskCount).map((task) => (
              <Task key={task.id} task={task} />
            ))}
          </ul>
        </section>
      )}

      <section className={styles.block}>
        <h2 className={styles.head}>
          {records.length > 0 ? `下载好的 ${records.length} 首` : "下载好的歌"}
        </h2>
        {records.length === 0 ? (
          isLoading ? (
            <Waiting>正在读下载的歌</Waiting>
          ) : (
            <EmptyNote
              art="record"
              title="还没下载过歌"
              hint="在「云端」「网上搜歌」或歌单里，点一首歌的「更多」，选「下载到本机」。没有网也能放。"
            />
          )
        ) : (
          <>
            <div className={online.tools}>
              <label className={online.find}>
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="在下载好的歌里找"
                  placeholder="找歌名、歌手、专辑"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              {loose.length > 0 && (
                <AskFirst
                  label="清空下载的歌"
                  question={`会删掉 ${loose.length} 首，腾出 ${formatStorageBytes(bytes)}，删了要重新下载。${pinned > 0 ? `标了「清空时留着」的 ${pinned} 首不动。` : ""}`}
                  yes={`删掉 ${loose.length} 首`}
                  onYes={() => void deleteDownloads(loose)}
                />
              )}
            </div>
            {songs.length === 0 ? (
              <EmptyNote art="lens" title="没有对得上的" hint="换个词试试。" />
            ) : (
              <div data-list>
                {songs.slice(0, rowCount).map((song, index) => (
                  <LibrarySongRow
                    key={song.id}
                    song={song}
                    index={index}
                    isCurrent={song.id === currentSongId}
                    onPlay={play}
                    onQueueNext={queueNext}
                    onRemove={remove}
                    removeLabel="删掉下载"
                    moreItems={moreItems}
                    note={notes[index]}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function listedState(downloading: number, speed: string, finished: number): string {
  return (
    [
      downloading > 0 && `正在下 ${downloading} 首，${speed}`,
      finished > 0 && `下好了 ${finished} 首`,
    ]
      .filter(Boolean)
      .join("，") || "现在没有在下"
  );
}
