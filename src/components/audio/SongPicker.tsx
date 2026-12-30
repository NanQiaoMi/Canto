"use client";

import React, { useDeferredValue, useMemo, useRef, useState } from "react";
import { SongRow, Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { EmptyLibrary } from "@/components/library/EmptyLibrary";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { VirtualList } from "@/components/shared/Glass/VirtualList";
import { describeBytes } from "@/lib/audio/formatConversion";
import type { Song } from "@/types/song";
import { PickRow } from "./AudioTool";
import styles from "./AudioTools.module.css";

const ROW_HEIGHT = 70;

/** 原来是什么格式、多大；不知道的不写 */
export const describeFile = (song: Pick<Song, "format" | "fileSize">): string =>
  [
    song.format?.replace(/^\./, "").toUpperCase(),
    song.fileSize ? describeBytes(song.fileSize) : undefined,
  ]
    .filter(Boolean)
    .join(" ") || "格式未知";

interface SongPickerProps {
  songs: Song[];
  /** 可以选好几首 */
  picked?: ReadonlySet<string>;
  onPick?: (picked: Set<string>) => void;
  /** 只选一首，点了就算 */
  onChoose?: (song: Song) => void;
  /** 已选几首后面再说一句 */
  summary?: string;
  metaOf?: (song: Song) => React.ReactNode;
}

/** 四个音频工具共用的选歌列表：能搜，按住 Shift 点另一首就选中一整段 */
export function SongPicker({
  songs,
  picked,
  onPick,
  onChoose,
  summary,
  metaOf = describeFile,
}: SongPickerProps) {
  const [query, setQuery] = useState("");
  const wanted = useDeferredValue(query.trim().toLowerCase());
  const anchor = useRef<string | null>(null);
  const shown = useMemo(
    () =>
      wanted
        ? songs.filter(({ title, artist, album }) =>
            `${title}\n${artist}\n${album ?? ""}`.toLowerCase().includes(wanted)
          )
        : songs,
    [songs, wanted]
  );

  const toggle = (index: number, isRange: boolean) => {
    if (!picked || !onPick) return;
    const { id } = shown[index];
    const next = new Set(picked);
    const from = isRange ? shown.findIndex((song) => song.id === anchor.current) : -1;
    const range =
      from < 0 ? [shown[index]] : shown.slice(Math.min(from, index), Math.max(from, index) + 1);
    const isOn = !picked.has(id);
    for (const song of range) {
      if (isOn) next.add(song.id);
      else next.delete(song.id);
    }
    anchor.current = id;
    onPick(next);
  };

  if (songs.length === 0) {
    return (
      <div className="flex-1">
        <EmptyLibrary hint="这里选的是曲库里的歌，先导入几首。" />
      </div>
    );
  }

  return (
    <>
      <div className={styles.find}>
        <input
          type="search"
          aria-label="搜曲库里的歌"
          placeholder="搜歌名、歌手或专辑"
          value={query}
          data-takes-escape={query ? "" : undefined}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || !query) return;
            // 先清掉搜的字，再按一次才关面板
            event.preventDefault();
            event.stopPropagation();
            setQuery("");
          }}
          className={sheetStyles.field}
        />
      </div>
      {picked && onPick && (
        <div className={`${sheetStyles.sub} !mt-0 mb-2`}>
          <span title="按住 Shift 点另一首，中间的一起选">
            已选 {picked.size} 首{summary && `，${summary}`}
          </span>
          <div className={sheetStyles.acts}>
            <Word
              disabled={shown.length === 0}
              onClick={() => onPick(new Set([...picked, ...shown.map((song) => song.id)]))}
            >
              全选
            </Word>
            <Word disabled={picked.size === 0} onClick={() => onPick(new Set())}>
              不选了
            </Word>
          </div>
        </div>
      )}
      {shown.length === 0 ? (
        <EmptyNote
          art="lens"
          title="没有找到"
          hint={`曲库里没有「${query.trim()}」，换个字试试。`}
        />
      ) : (
        <VirtualList
          items={shown}
          itemHeight={ROW_HEIGHT}
          getItemKey={(song) => song.id}
          className="custom-scrollbar min-h-0 flex-1 pr-3"
          renderItem={(song, index) =>
            onChoose ? (
              <SongRow
                title={song.title}
                note={formatArtist(song.artist)}
                cover={song.cover}
                meta={metaOf(song)}
                onClick={() => onChoose(song)}
              />
            ) : (
              <PickRow
                data-pick-index={index}
                title={song.title}
                note={formatArtist(song.artist)}
                cover={song.cover ?? ""}
                meta={metaOf(song)}
                picked={picked?.has(song.id) ?? false}
                onClick={(event) => toggle(index, event.shiftKey)}
              />
            )
          }
        />
      )}
    </>
  );
}
