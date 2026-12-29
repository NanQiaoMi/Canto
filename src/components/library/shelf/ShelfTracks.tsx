"use client";

import React, { useState } from "react";
import { usePlaybackProgress } from "@/components/paper/PaperProgress";
import { HeartMark } from "@/components/paper/HeartMark";
import { sheetStyles, Word } from "@/components/paper/SideSheet";
import { Waiting } from "@/components/paper/Waiting";
import { VirtualList } from "@/components/shared/Glass/VirtualList";
import { songMenuProps } from "@/lib/songMenu/songMenu";
import { useFavoritesStore } from "@/store/favoritesStore";
import type { Song } from "@/types/song";
import { formatTime } from "@/utils/formatTime";
import type { ShelfRecordItem } from "./shelfSections";
import styles from "./RecordShelf.module.css";

const ROW = 44;

export interface ShelfTracksProps {
  item: ShelfRecordItem;
  songs: Song[];
  status: "ready" | "loading" | "error";
  currentSongId?: string;
  /** 正在放这一张 */
  isPlaying: boolean;
  onPlay: () => void;
  onPlaySong: (song: Song) => void;
  onShuffle: () => void;
  onEnqueue: () => void;
  onRetry: () => void;
  onBack: () => void;
}

/** 正在放的那首，时长线从左往右变成专色 */
function Played() {
  const { currentTime, duration } = usePlaybackProgress();
  const share = duration > 0 ? currentTime / duration : 0;
  return <s style={{ transform: `scaleX(${share.toFixed(4)})` }} />;
}

/** 抽出来那张旁边的字：名字、几个动作、曲目 */
export function ShelfTracks({
  item,
  songs,
  status,
  currentSongId,
  isPlaying,
  onPlay,
  onPlaySong,
  onShuffle,
  onEnqueue,
  onRetry,
  onBack,
}: ShelfTracksProps) {
  const favorites = useFavoritesStore((state) => state.favorites);
  const toggleFavorite = useFavoritesStore((state) => state.toggleFavorite);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const liked = new Set(favorites.map(({ id }) => id));
  const visible = q
    ? songs.filter((song) =>
        [song.title, song.artist, song.album].some((text) => text?.toLowerCase().includes(q))
      )
    : songs;
  const isEmpty = songs.length === 0;
  const longest = Math.max(1, ...songs.map(({ duration }) => duration || 0));
  const { song } = item;
  const note = song
    ? [song.artist || "未知歌手", song.album && `《${song.album}》`].filter(Boolean).join("，")
    : `${status === "ready" ? songs.length : item.count} 首，${item.from}`;

  return (
    <>
      <h3 className={styles.name} title={item.title}>
        {item.title}
      </h3>
      <div className={styles.about}>
        <span title={note}>{note}</span>
        {songs.length > 1 && (
          <input
            type="text"
            className={sheetStyles.field}
            aria-label={`在「${item.title}」里搜歌`}
            placeholder="搜歌名或歌手"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        )}
      </div>
      <div className={styles.acts}>
        <button
          type="button"
          className={sheetStyles.solid}
          disabled={status !== "loading" && isEmpty && !item.cloudId}
          onClick={onPlay}
        >
          {isPlaying ? "暂停" : "播放"}
        </button>
        {!song && (
          <Word disabled={isEmpty} onClick={onShuffle}>
            随机放
          </Word>
        )}
        <Word disabled={isEmpty} onClick={onEnqueue}>
          加到最后
        </Word>
        <Word onClick={onBack}>放回去</Word>
      </div>
      <div
        className={styles.tracks}
        data-list
        aria-label={`${item.title}的曲目`}
        role="group"
        style={{ "--rows": `${visible.length * ROW}px` } as React.CSSProperties}
      >
        {status === "loading" ? (
          <Waiting className="py-5 text-soft">正在读取曲目</Waiting>
        ) : status === "error" ? (
          <p role="alert" className="flex flex-wrap gap-x-5 py-5">
            平台没有给出曲目，可能是网络断了或登录过期
            <Word onClick={onRetry}>再试一次</Word>
          </p>
        ) : visible.length === 0 ? (
          <p role="status" className="py-5 text-soft">
            {q ? `这张里没有「${query.trim()}」，换个词试试` : "这张歌单是空的"}
          </p>
        ) : (
          <VirtualList
            className={`${styles.list} h-full`}
            items={visible}
            itemHeight={ROW}
            getItemKey={(track, index) => `${track.id}-${index}`}
            renderItem={(track, index) => {
              const isLiked = liked.has(track.id);
              return (
                <div
                  className={styles.track}
                  data-list-row
                  aria-current={track.id === currentSongId || undefined}
                  {...songMenuProps(track)}
                >
                  {!song && track.duration > 0 && (
                    <u
                      aria-hidden="true"
                      style={{ "--long": track.duration / longest } as React.CSSProperties}
                    >
                      {track.id === currentSongId && <Played />}
                    </u>
                  )}
                  <button type="button" data-row-main onClick={() => onPlaySong(track)}>
                    <i>{index + 1}</i>
                    <span title={`${track.title}，${track.artist}`}>
                      <b>{track.title}</b>
                      {!song && track.artist}
                    </span>
                    <i>{track.duration > 0 ? formatTime(track.duration) : ""}</i>
                  </button>
                  <button
                    type="button"
                    className={styles.heart}
                    aria-label={isLiked ? `取消喜欢 ${track.title}` : `喜欢 ${track.title}`}
                    aria-pressed={isLiked}
                    onClick={() => toggleFavorite(track)}
                  >
                    <HeartMark key={track.id} isOn={isLiked} size={18} />
                  </button>
                </div>
              );
            }}
          />
        )}
      </div>
    </>
  );
}
