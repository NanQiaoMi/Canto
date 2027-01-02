"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatArtist } from "@/lib/library/artistName";
import { Word } from "@/components/paper/SideSheet";
import { getSearchSourceLabel } from "@/components/search/SearchResultsList";
import { useGradualCount } from "@/hooks/useGradualCount";
import { songKey, useSongPicking } from "@/hooks/useSongPicking";
import { isLibraryCovered, isTuckedAway } from "@/lib/library/layers";
import type { SongMenuItem } from "@/lib/songMenu/songMenu";
import { keepSongs } from "@/store/actions/keepActions";
import { showToast } from "@/store/actions/uiActions";
import { useAudioStore } from "@/store/audioStore";
import { useFavoritesStore } from "@/store/favoritesStore";
import { usePlayerStore } from "@/store/playerStore";
import { useQueueStore } from "@/store/queueStore";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import type { Song } from "@/types/song";
import { PlaylistTray } from "../playlists/PlaylistTray";
import styles from "../LibraryHub.module.css";
import { LibrarySongRow } from "./LibrarySongRow";
import online from "./Online.module.css";

interface OnlineSongListProps {
  songs: Song[];
  /** 排在「选几首」前面的几个控件 */
  children?: React.ReactNode;
  /** 接在歌手后面的一句 */
  noteOf?: (song: Song) => string | undefined;
  /** 菜单里多一项「在网上搜这位歌手」 */
  onSearchArtist?: (artist: string) => void;
}

/** 网上的歌：能放、下载、收藏、加进歌单，也能选几首一起办。云端、全网搜歌和歌单里都用它 */
export function OnlineSongList({ songs, children, noteOf, onSearchArtist }: OnlineSongListProps) {
  const playQueue = useAudioStore((state) => state.playQueue);
  const insertNext = useQueueStore((state) => state.insertNext);
  const addToQueue = useQueueStore((state) => state.addToQueue);
  const currentSongId = usePlayerStore((state) => state.currentSong?.id);
  const addBatchDownloads = useOfflineDownloadStore((state) => state.addBatchDownloads);
  const offlineRecords = useOfflineDownloadStore((state) => state.offlineRecords);
  const favorites = useFavoritesStore((state) => state.favorites);
  const toggleFavorite = useFavoritesStore((state) => state.toggleFavorite);
  const offlineIds = useMemo(
    () => new Set(offlineRecords.map(({ songId }) => String(songId))),
    [offlineRecords]
  );
  const favoriteIds = useMemo(() => new Set(favorites.map(({ id }) => id)), [favorites]);

  const listRef = useRef<HTMLDivElement>(null);
  const rowCount = useGradualCount(songs.length);
  const { picked, pickedSongs, isAll, pick, pickAll, start, stop } = useSongPicking(songs);
  const [isChoosing, setChoosing] = useState(false);
  const isPicking = picked !== null;

  const play = useCallback((index: number) => playQueue(songs, index), [playQueue, songs]);
  const queueNext = useCallback(
    (song: Song) => {
      insertNext(song);
      showToast(`下一首放《${song.title}》`, "success");
    },
    [insertNext]
  );
  const download = useCallback(
    (list: Song[]) => {
      const missing = list.filter(({ id }) => !offlineIds.has(String(id)));
      if (missing.length === 0) {
        showToast(list.length > 1 ? "这些歌都已经下载好了" : "这首已经下载好了");
        return;
      }
      addBatchDownloads(missing, "lossless");
      showToast(`开始下载 ${missing.length} 首，进度在「存储」里看`);
    },
    [addBatchDownloads, offlineIds]
  );
  const downloadOne = useCallback((song: Song) => download([song]), [download]);

  const moreItems = useCallback(
    (song: Song): SongMenuItem[] => {
      const items: SongMenuItem[] = [
        {
          label: favoriteIds.has(song.id) ? "取消收藏" : "收藏",
          run: () => toggleFavorite(song),
        },
      ];
      for (const other of song.alternateSources ?? []) {
        items.push({
          label: `放${getSearchSourceLabel(other.source)}的这一版`,
          run: () => playQueue([other], 0),
        });
      }
      if (onSearchArtist && song.artist) {
        items.push({ label: "在网上搜这位歌手", run: () => onSearchArtist(song.artist) });
      }
      items.push({
        label: "复制歌名和歌手",
        run: () => {
          navigator.clipboard.writeText(`${song.title} - ${formatArtist(song.artist)}`).then(
            () => showToast("复制好了", "success"),
            () => showToast("没复制成，再试一次", "error")
          );
        },
      });
      return items;
    },
    [favoriteIds, toggleFavorite, playQueue, onSearchArtist]
  );

  const describe = (song: Song) => {
    const others = song.alternateSources?.length ?? 0;
    return [
      offlineIds.has(String(song.id)) && "已下载",
      others > 0 && `另有 ${others} 个来源`,
      noteOf?.(song),
    ]
      .filter(Boolean)
      .join("，");
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTuckedAway(listRef.current) || isLibraryCovered()) return;
      if (event.key === "Escape" && isPicking) {
        event.preventDefault();
        stop();
        return;
      }
      const isSelectAll = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a";
      if (!isSelectAll || (event.target as Element).closest?.("input, textarea")) return;
      event.preventDefault();
      pickAll();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPicking, pickAll, stop]);

  const favoritePicked = () => {
    const fresh = pickedSongs.filter(({ id }) => !favoriteIds.has(id));
    for (const song of fresh) toggleFavorite(song);
    showToast(fresh.length > 0 ? `收藏了 ${fresh.length} 首` : "这些歌本来就收藏了", "success");
    stop();
  };

  return (
    <div>
      <div className={online.tools}>
        {children}
        {songs.length > 0 && (
          <Word aria-pressed={isPicking} onClick={isPicking ? stop : start}>
            选几首
          </Word>
        )}
      </div>

      {isPicking && (
        <div className={styles.picking}>
          {/* 按 Esc 先不选了，不关曲库 */}
          <span data-library-layer="" hidden />
          <span role="status">选了 {pickedSongs.length} 首</span>
          <Word onClick={isAll ? start : pickAll}>{isAll ? "全不选" : "全选"}</Word>
          <Word
            disabled={pickedSongs.length === 0}
            onClick={() => {
              download(pickedSongs);
              stop();
            }}
          >
            下载
          </Word>
          <Word
            disabled={pickedSongs.length === 0}
            onClick={() => {
              for (const song of pickedSongs) addToQueue(song);
              showToast(`${pickedSongs.length} 首加到「接着放」的最后了`, "success");
              stop();
            }}
          >
            接着放
          </Word>
          <Word disabled={pickedSongs.length === 0} onClick={favoritePicked}>
            收藏
          </Word>
          <Word disabled={pickedSongs.length === 0} onClick={() => setChoosing(true)}>
            加进歌单
          </Word>
          <Word
            disabled={pickedSongs.length === 0}
            onClick={() => {
              if (keepSongs(pickedSongs)) stop();
            }}
          >
            收进曲库
          </Word>
          <Word onClick={stop}>不选了</Word>
        </div>
      )}

      <div data-list ref={listRef}>
        {songs.slice(0, rowCount).map((song, index) => (
          <LibrarySongRow
            key={`${songKey(song)}:${index}`}
            song={song}
            index={index}
            isCurrent={song.id === currentSongId}
            onPlay={play}
            onQueueNext={queueNext}
            onDownload={offlineIds.has(String(song.id)) ? undefined : downloadOne}
            moreItems={moreItems}
            note={describe(song) || undefined}
            isPicked={picked ? picked.has(songKey(song)) : undefined}
            onPick={pick}
          />
        ))}
      </div>

      {isChoosing && (
        <PlaylistTray
          songs={pickedSongs}
          onAdded={() => {
            setChoosing(false);
            stop();
          }}
          onClose={() => setChoosing(false)}
        />
      )}
    </div>
  );
}
