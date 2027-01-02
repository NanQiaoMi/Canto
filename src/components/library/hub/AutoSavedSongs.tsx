"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { AskFirst } from "@/components/paper/AskFirst";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { Word } from "@/components/paper/SideSheet";
import { Waiting } from "@/components/paper/Waiting";
import { useGradualCount } from "@/hooks/useGradualCount";
import { useNetworkAudioCache } from "@/hooks/useNetworkAudioCache";
import {
  CACHE_LIMITS_GB,
  getAllCachedAudioMeta,
  readCacheLimitGb,
  setCacheLimitGb,
  type CachedNetworkAudioMeta,
} from "@/services/networkAudioCache";
import { showToast } from "@/store/actions/uiActions";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { useQueueStore } from "@/store/queueStore";
import { formatStorageBytes, useStorageAnalyticsStore } from "@/store/useStorageAnalyticsStore";
import type { Song } from "@/types/song";
import { LibrarySongRow } from "./LibrarySongRow";
import online from "./Online.module.css";
import { SettingLine } from "./SettingLine";
import styles from "./Storage.module.css";
import { StorageSection } from "./StorageSection";
import { TextTabs } from "./TextTabs";

const LIMITS = CACHE_LIMITS_GB.map((limit) => [String(limit), `${limit} GB`] as const);

const toSong = (item: CachedNetworkAudioMeta): Song => {
  const source = item.source || "netease";
  return {
    id: item.songId,
    title: item.title || "没有歌名",
    artist: item.artist || "没有歌手",
    album: item.album,
    duration: item.duration || 0,
    cover: item.cover,
    source,
    audioUrl: `cached://${source}/${item.songId}`,
  };
};
const keyOf = ({ id, source }: Song) => `${source}/${id}`;

/** 网上的歌放过一次自动存下的。只在这里管，和下载的、存进曲库的是三批文件 */
export function AutoSavedSongs() {
  const { clearAllCache, deleteSongCache } = useNetworkAudioCache();
  const measure = useStorageAnalyticsStore((state) => state.refreshAnalytics);
  const playQueue = useAudioStore((state) => state.playQueue);
  const insertNext = useQueueStore((state) => state.insertNext);
  const currentSongId = usePlayerStore((state) => state.currentSong?.id);
  /** null 是还没读到 */
  const [items, setItems] = useState<CachedNetworkAudioMeta[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(readCacheLimitGb);

  const load = useCallback(
    () =>
      getAllCachedAudioMeta().then(
        (list) => {
          setItems(list.sort((a, b) => b.lastPlayedAt - a.lastPlayedAt));
          setError(null);
        },
        // 读不出来时留着上次读到的，不能看起来像被清空了
        (reason: unknown) => setError(reason instanceof Error ? reason.message : "浏览器没有说原因")
      ),
    []
  );
  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!items || !q) return items ?? [];
    return items.filter(({ title, artist }) =>
      [title, artist].some((text) => text?.toLowerCase().includes(q))
    );
  }, [items, query]);
  const songs = useMemo(() => visible.map(toSong), [visible]);
  const rowCount = useGradualCount(songs.length);
  const count = items?.length ?? 0;
  const bytes = (items ?? []).reduce((sum, { fileSize }) => sum + (fileSize || 0), 0);

  const change = async (next: number) => {
    setLimit(next);
    try {
      const removed = await setCacheLimitGb(next);
      if (removed > 0) showToast(`清掉了最久没听的 ${removed} 首`);
    } catch {
      setLimit(readCacheLimitGb());
      showToast("没记下来，浏览器给的空间满了", "error");
    }
    await load();
    void measure();
  };
  const clear = async () => {
    const left = await clearAllCache().catch(() => count);
    await load();
    void measure();
    if (left > 0) showToast("没清干净，再试一次", "error");
    else showToast("清掉了", "success");
  };
  const remove = useCallback(
    (song: Song) => {
      void deleteSongCache(song.id, song.source).then(
        async () => {
          await load();
          void measure();
          showToast(`《${song.title}》删掉了，下次听到时会再存`, "success");
        },
        () => showToast("没删掉，再试一次", "error")
      );
    },
    [deleteSongCache, load, measure]
  );
  const play = useCallback((index: number) => playQueue(songs, index), [playQueue, songs]);
  const queueNext = useCallback(
    (song: Song) => {
      insertNext(song);
      showToast(`下一首放《${song.title}》`, "success");
    },
    [insertNext]
  );

  return (
    <StorageSection place="autosaved" className={styles.block}>
      <h2 className={styles.head}>
        {count > 0 ? `听过自动存下的 ${count} 首` : "听过自动存下的歌"}
      </h2>
      <p className={styles.soft}>
        网上的歌放过一次就存下来，再听时不用等。
        {count > 0 && `现在占 ${formatStorageBytes(bytes)}。`}
      </p>
      <SettingLine title="最多占多少" note="满了先清最久没听的，最多 200 首">
        <TextTabs
          label="自动存下的歌最多占多少"
          value={String(limit)}
          options={LIMITS}
          onChange={(value) => void change(Number(value))}
        />
      </SettingLine>
      {error && (
        <div role="alert" className={styles.act}>
          <p>没读出来：{error}</p>
          <Word onClick={() => void load()}>重试</Word>
        </div>
      )}
      {items === null ? (
        !error && <Waiting>正在读存下的歌</Waiting>
      ) : count === 0 ? (
        !error && (
          <EmptyNote art="record" title="还没有存下的" hint="放一首网上的歌，放完就会在这里。" />
        )
      ) : (
        <>
          <div className={online.tools}>
            <label className={online.find}>
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <input
                type="search"
                aria-label="在自动存下的歌里找"
                placeholder="找歌名、歌手"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <AskFirst
              label="清空自动存下的"
              question={`清掉 ${count} 首，腾出 ${formatStorageBytes(bytes)}。导入的和下载的歌不动，以后听到时会再存。`}
              yes={`清掉 ${count} 首`}
              onYes={() => void clear()}
            />
          </div>
          {songs.length === 0 ? (
            <EmptyNote art="lens" title="没有对得上的" hint="换个词试试。" />
          ) : (
            <div data-list>
              {songs.slice(0, rowCount).map((song, index) => (
                <LibrarySongRow
                  key={keyOf(song)}
                  song={song}
                  index={index}
                  isCurrent={song.id === currentSongId}
                  onPlay={play}
                  onQueueNext={queueNext}
                  onRemove={remove}
                  removeLabel="删掉存下的"
                  note={formatStorageBytes(visible[index].fileSize || 0)}
                />
              ))}
            </div>
          )}
        </>
      )}
    </StorageSection>
  );
}
