"use client";

import React, { useState } from "react";
import { formatArtist } from "@/lib/library/artistName";
import { Play, Plus, Search, Shuffle, X } from "lucide-react";
import { Waiting } from "@/components/paper/Waiting";
import { HeartMark } from "@/components/paper/HeartMark";
import { Button, ListRow, surfaceClassName } from "@/components/ui/base";
import { EmptyArt } from "@/components/paper/EmptyArt";
import { songMenuProps } from "@/lib/songMenu/songMenu";
import type { Song } from "@/types/song";

interface Shelf3DTrackPanelProps {
  title: string;
  songs: Song[];
  status: "ready" | "loading" | "error";
  currentSongId?: string;
  isPlaying: boolean;
  /** 宽屏停在右侧，否则从底部升起 */
  sidePanel: boolean;
  width: number;
  top: number;
  isFavorite: (id: string) => boolean;
  onToggleFavorite: (song: Song) => void;
  onPlay: (songs: Song[], start: Song) => void;
  onShuffle: (songs: Song[]) => void;
  onEnqueue: (songs: Song[]) => void;
  onRetry: () => void;
  onClose: () => void;
}

const formatDuration = (seconds: number) =>
  seconds > 0
    ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`
    : "";

export function Shelf3DTrackPanel({
  title,
  songs,
  status,
  currentSongId,
  isPlaying,
  sidePanel,
  width,
  top,
  isFavorite,
  onToggleFavorite,
  onPlay,
  onShuffle,
  onEnqueue,
  onRetry,
  onClose,
}: Shelf3DTrackPanelProps) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const visible = q
    ? songs.filter(
        (song) => song.title.toLowerCase().includes(q) || song.artist.toLowerCase().includes(q)
      )
    : songs;
  const empty = songs.length === 0;

  return (
    <>
      {!sidePanel && (
        <button
          type="button"
          aria-label="收起曲目列表"
          onClick={onClose}
          className="shelf-hud-interactive absolute inset-0 z-30 cursor-default bg-black/50"
        />
      )}
      <section
        aria-label={`${title}的曲目`}
        data-list
        className={`${surfaceClassName("float")} shelf-hud-interactive absolute z-40 flex flex-col p-4 ${
          sidePanel ? "bottom-4 right-4" : "inset-x-0 bottom-0 h-[68dvh] rounded-b-none"
        }`}
        style={sidePanel ? { top, width: width - 32 } : undefined}
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-title font-black text-fg">{title}</h3>
            <p className="text-caption text-fg-tertiary">
              {status === "ready" ? `${songs.length} 首歌` : "\u00a0"}
            </p>
          </div>
          <Button variant="ghost" aria-label="收起曲目列表" title="收起" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            className="!bg-ink !text-paper hover:!bg-ink/85"
            icon={<Play className="h-3.5 w-3.5 fill-current" />}
            disabled={empty}
            onClick={() => onPlay(songs, songs[0])}
          >
            播放全部
          </Button>
          <Button
            icon={<Shuffle className="h-3.5 w-3.5" />}
            disabled={empty}
            onClick={() => onShuffle(songs)}
          >
            随机
          </Button>
          <Button
            icon={<Plus className="h-3.5 w-3.5" />}
            disabled={empty}
            onClick={() => onEnqueue(songs)}
          >
            加到接着放
          </Button>
        </div>

        <label className="mt-3 flex h-9 items-center gap-2 border-b-2 border-ink px-1">
          <Search className="h-3.5 w-3.5 shrink-0 text-fg-tertiary" />
          <input
            type="text"
            aria-label="在曲目列表中搜索"
            placeholder="搜索歌名或歌手"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-0 flex-1 bg-transparent text-body text-fg placeholder:text-fg-tertiary focus:outline-none"
          />
        </label>

        <div className="custom-scrollbar mt-2 min-h-0 flex-1 overflow-y-auto">
          {status === "loading" ? (
            <Waiting className="justify-center py-12 text-body text-fg-tertiary">
              正在读取曲目
            </Waiting>
          ) : status === "error" ? (
            <div className="flex flex-col items-center gap-3 py-12">
              <p className="text-body text-fg-tertiary">曲目没有读取出来</p>
              <Button onClick={onRetry}>重试</Button>
            </div>
          ) : visible.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center text-body text-fg-tertiary">
              <EmptyArt kind={q ? "lens" : "record"} />
              <p>
                {q ? `没有找到“${query.trim()}”，换个词试试。` : "这里还没有歌曲，换一张歌单看看。"}
              </p>
            </div>
          ) : (
            visible.map((song, index) => {
              const isCurrent = currentSongId === song.id;
              const favorite = isFavorite(song.id);
              return (
                <div key={`${song.id}-${index}`} {...songMenuProps(song)}>
                  <ListRow
                    // 上千首时跳过屏幕外的行，避免打开列表时卡顿
                    className={`[contain-intrinsic-size:auto_56px] [content-visibility:auto] ${
                      isCurrent
                        ? "bg-field before:hidden [&_*]:!text-field-on"
                        : "hover:bg-fg/[0.06]"
                    }`}
                    title={song.title}
                    subtitle={
                      isCurrent && isPlaying
                        ? `正在播放，${formatArtist(song.artist)}`
                        : formatArtist(song.artist)
                    }
                    active={isCurrent}
                    onClick={() => onPlay(songs, song)}
                    leading={
                      <img
                        src={song.cover || "/default-cover.svg"}
                        alt=""
                        loading="lazy"
                        className="h-10 w-10 rounded-control object-cover"
                      />
                    }
                    trailing={
                      <span className="flex items-center gap-1 tabular-nums">
                        {formatDuration(song.duration)}
                        <button
                          type="button"
                          aria-label={favorite ? `取消收藏 ${song.title}` : `收藏 ${song.title}`}
                          aria-pressed={favorite}
                          onClick={() => onToggleFavorite(song)}
                          className="rounded-control p-2 text-ink hover:bg-fg/[0.06]"
                        >
                          <HeartMark isOn={favorite} size={16} />
                        </button>
                      </span>
                    }
                  />
                </div>
              );
            })
          )}
        </div>
      </section>
    </>
  );
}
