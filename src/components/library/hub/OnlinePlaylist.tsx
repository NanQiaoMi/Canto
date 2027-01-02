"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatArtist } from "@/lib/library/artistName";
import { Search } from "lucide-react";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { sheetStyles, Word } from "@/components/paper/SideSheet";
import { Waiting } from "@/components/paper/Waiting";
import { hasCover } from "@/hooks/useMissingCovers";
import { useSavedOrigins } from "@/hooks/useSavedOrigins";
import { isLibraryCovered, isTuckedAway } from "@/lib/library/layers";
import { PLAYLIST_PLATFORM_NAMES, type PlaylistPlatform } from "@/lib/playlists/platforms";
import {
  playlistKey,
  readPlaylistTracks,
  saveReadPlaylist,
} from "@/store/actions/playlistImportActions";
import { showToast } from "@/store/actions/uiActions";
import { useAudioStore } from "@/store/audioStore";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import type { CloudPlaylist } from "@/store/userAccountStore";
import type { Song } from "@/types/song";
import { PlaylistCover } from "../playlists/PlaylistCover";
import styles from "../playlists/Playlists.module.css";
import online from "./Online.module.css";
import { OnlineSongList } from "./OnlineSongList";

export type OnlinePlaylistInfo = Pick<
  CloudPlaylist,
  "id" | "source" | "name" | "coverImgUrl" | "trackCount" | "playCount" | "description"
> & { creatorName?: string };

interface OnlinePlaylistProps {
  playlist: OnlinePlaylistInfo;
  /** account 是自己账号里的；link 是搜来的公开歌单，以后按链接更新 */
  via: "account" | "link";
  onBack: () => void;
}

const NO_SONGS: Song[] = [];
const TOP_ARTISTS = 3;

const countText = (count: number) => {
  if (count >= 1e8) return `${(count / 1e8).toFixed(1)} 亿次`;
  return count >= 1e4 ? `${(count / 1e4).toFixed(1)} 万次` : `${count} 次`;
};

/** 总时长只加写着时长的歌 */
function lengthText(songs: Song[]): string {
  const known = songs.filter(({ duration }) => duration > 0);
  if (known.length === 0) return "";
  const minutes = Math.round(known.reduce((sum, { duration }) => sum + duration, 0) / 60);
  const text = minutes < 60 ? `${minutes} 分钟` : `${(minutes / 60).toFixed(1)} 小时`;
  return known.length < songs.length ? `至少 ${text}` : `约 ${text}`;
}

function topArtists(songs: Song[]): string {
  const counts = new Map<string, number>();
  for (const { artist } of songs) {
    if (artist && artist !== "未知歌手") counts.set(artist, (counts.get(artist) ?? 0) + 1);
  }
  return [...counts]
    .filter(([, count]) => count > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_ARTISTS)
    .map(([artist, count]) => `${formatArtist(artist)} ${count} 首`)
    .join("，");
}

/** 平台上的一张歌单：先读出来看，喜欢再导入 */
export function OnlinePlaylist({ playlist, via, onBack }: OnlinePlaylistProps) {
  const { id, source, name, coverImgUrl, trackCount, playCount, creatorName, description } =
    playlist;
  const playQueue = useAudioStore((state) => state.playQueue);
  const addBatchDownloads = useOfflineDownloadStore((state) => state.addBatchDownloads);
  const isSaved = useSavedOrigins().has(playlistKey(playlist));

  const pageRef = useRef<HTMLElement>(null);
  const [songs, setSongs] = useState<Song[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    readPlaylistTracks({ id, source }, controller.signal).then(
      (found) => {
        if (!controller.signal.aborted) setSongs(found);
      },
      (error) => {
        if (controller.signal.aborted) return;
        // 断网时浏览器给的是英文
        const isPlain = error instanceof Error && /[一-龥]/.test(error.message);
        setProblem(isPlain ? error.message : "网络不通");
      }
    );
    return () => controller.abort();
  }, [id, source, attempt]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (isTuckedAway(pageRef.current) || isLibraryCovered()) return;
      // 正挑着歌，先不挑了，留在这一页
      if ((pageRef.current?.querySelectorAll("[data-library-layer]").length ?? 0) > 1) return;
      onBack();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onBack]);

  const focusBack = useCallback((button: HTMLButtonElement | null) => {
    button?.focus({ preventScroll: true });
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!songs || !q) return songs ?? NO_SONGS;
    return songs.filter((song) =>
      [song.title, song.artist, song.album].some((text) => text?.toLowerCase().includes(q))
    );
  }, [songs, query]);

  const from = PLAYLIST_PLATFORM_NAMES[source as PlaylistPlatform] ?? source;
  const top = useMemo(() => topArtists(songs ?? NO_SONGS), [songs]);
  const length = useMemo(() => lengthText(songs ?? NO_SONGS), [songs]);
  const facts = [
    `${songs?.length ?? trackCount} 首`,
    length,
    `来自${from}`,
    creatorName && `${creatorName} 做的`,
    playCount > 0 && `被听过 ${countText(playCount)}`,
  ].filter(Boolean);
  const missing = songs ? trackCount - songs.length : 0;

  const save = () => {
    if (!songs) return;
    try {
      const { saved } = saveReadPlaylist(playlist, songs, via);
      showToast(
        isSaved
          ? `「${name}」更新好了，现在 ${saved} 首`
          : `「${name}」导入了 ${saved} 首，在「歌单」里`,
        "success"
      );
    } catch (error) {
      showToast(`没导入成：${error instanceof Error ? error.message : "再试一次"}`, "error");
    }
  };

  return (
    <article ref={pageRef} aria-label={name} className={styles.detail}>
      {/* 按 Esc 先回到这一排，不关曲库 */}
      <span data-library-layer="" hidden />
      <Word ref={focusBack} onClick={onBack} className={online.back}>
        返回
      </Word>
      <header className={styles.head}>
        <div data-playlist-hero className={styles.cover}>
          <PlaylistCover
            covers={hasCover(coverImgUrl) ? [coverImgUrl] : []}
            sizes="260px"
            priority
          />
        </div>
        <div className={styles.about}>
          <h2 className={styles.name} title={name}>
            {name}
          </h2>
          <p className={styles.soft}>{facts.join("，")}</p>
          {top && <p className={styles.soft}>唱得最多的：{top}</p>}
          {description && <p className={`${styles.note} ${online.words}`}>{description}</p>}
          {missing > 0 && (
            <p className={styles.soft}>
              平台写着 {trackCount} 首，其中 {missing} 首已下架或读不到
            </p>
          )}
          {songs && songs.length > 0 && (
            <div className={styles.words}>
              <button
                type="button"
                onClick={() => playQueue(songs, 0)}
                className={sheetStyles.solid}
              >
                播放全部
              </button>
              <Word
                onClick={() => {
                  addBatchDownloads(songs, "lossless");
                  showToast(`开始下载 ${songs.length} 首，进度在「存储」里看`);
                }}
              >
                下载到本机
              </Word>
              <Word onClick={save}>{isSaved ? "更新已导入的那张" : "导入"}</Word>
            </div>
          )}
        </div>
      </header>

      {problem ? (
        <div role="alert" className={styles.empty}>
          <b>这张歌单没读出来</b>
          <p className={`${styles.soft} mb-4`}>{problem}。如果是私密歌单，要登录建它的那个账号。</p>
          <Word
            onClick={() => {
              setProblem(null);
              setAttempt((count) => count + 1);
            }}
          >
            再读一次
          </Word>
        </div>
      ) : !songs ? (
        <Waiting className="mt-8">正在读歌单里的歌</Waiting>
      ) : songs.length === 0 ? (
        <EmptyNote art="record" title="这张歌单里没有歌" />
      ) : (
        <OnlineSongList songs={visible}>
          <label className={online.find}>
            <Search className="h-4 w-4 shrink-0" />
            <input
              type="text"
              aria-label="在这张歌单里找歌"
              placeholder="找歌名、歌手、专辑"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          {visible.length === 0 && (
            <EmptyNote art="lens" title="这张歌单里没有找到" hint="换个词试试。">
              <Word onClick={() => setQuery("")}>看全部</Word>
            </EmptyNote>
          )}
        </OnlineSongList>
      )}
    </article>
  );
}
