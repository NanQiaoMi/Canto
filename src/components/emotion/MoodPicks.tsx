"use client";

import React, { useState } from "react";
import { BarSlider, formatArtist, sheetStyles, SongRow, Word } from "@/components/paper/SideSheet";
import { VirtualList } from "@/components/shared/Glass/VirtualList";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { useAreaNames } from "@/lib/emotion/areaNames";
import { getEmotionSourceLabel } from "@/lib/emotion/localEmotionEstimator";
import { areaAt, MOOD_AREAS } from "@/lib/emotion/moodMap";
import type { SongMenuOptions } from "@/lib/songMenu/songMenu";
import type { EmotionPoint } from "@/types/emotion";
import type { Song } from "@/types/song";
import styles from "./EmotionMatrix.module.css";

/** 什么都没挑：九片各有几首，排法和地图一样 */
export function AreaGrid({
  points,
  onArea,
}: {
  points: EmotionPoint[];
  onArea: (areaId: string) => void;
}) {
  const nameOf = useAreaNames();
  const counts = new Map<string, number>();
  for (const point of points) {
    const { id } = areaAt(point);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return (
    <div className={styles.areas} role="group" aria-label="九片地方">
      {MOOD_AREAS.map((area) => {
        const count = counts.get(area.id) ?? 0;
        return (
          <button
            key={area.id}
            type="button"
            disabled={count === 0}
            onClick={() => onArea(area.id)}
          >
            <b>{nameOf(area)}</b>
            <span>{count} 首</span>
          </button>
        );
      })}
    </div>
  );
}

interface SongCardProps {
  point: EmotionPoint;
  isPlacing: boolean;
  onPlay: () => void;
  onSimilar: () => void;
  onPlace: (isOn: boolean) => void;
  onForget: () => void;
}

/** 挑了一首 */
export function SongCard({
  point,
  isPlacing,
  onPlay,
  onSimilar,
  onPlace,
  onForget,
}: SongCardProps) {
  const nameOf = useAreaNames();
  // 估的描述后面带着「· 本地估算」，前面已经说了
  const mood = point.description?.replace(/\s*[·•].*$/, "");
  return (
    <section className={styles.card} aria-label={point.title}>
      <span className={styles.cover}>
        <CoverImage src={point.cover} alt="" sizes="120px" className="object-cover" />
      </span>
      <div className="min-w-0">
        <h3 className={sheetStyles.big} title={point.title}>
          {point.title}
        </h3>
        <p>{formatArtist(point.artist)}</p>
        <p className="mt-2 text-soft">
          在「{nameOf(areaAt(point))}」，{getEmotionSourceLabel(point.source)}
          {mood && `：${mood}`}
        </p>
      </div>
      {isPlacing ? (
        <div className={styles.acts}>
          <span role="status">在地图上点一个新位置</span>
          <Word onClick={() => onPlace(false)}>不挪了</Word>
        </div>
      ) : (
        <div className={styles.acts}>
          <button type="button" className={sheetStyles.solid} onClick={onPlay}>
            播放
          </button>
          <Word onClick={onSimilar}>找相似</Word>
          <Word onClick={() => onPlace(true)}>挪位置</Word>
          {point.source === "manual" && <Word onClick={onForget}>放回估的位置</Word>}
        </div>
      )}
    </section>
  );
}

interface SongSetProps {
  title: string;
  /** 按什么排的 */
  note: string;
  songs: Song[];
  playingId?: string;
  /** 画线和找相似能调几首 */
  count?: { value: number; max: number; onChange: (count: number) => void };
  /** 九片可以改名 */
  onRename?: (name: string) => void;
  menuOf: (song: Song) => SongMenuOptions;
  onPlay: (from?: Song) => void;
  onEnqueue: () => void;
  onSave: (name: string) => void;
  onClear: () => void;
}

/** 挑了一批：能放、能存成歌单 */
export function SongSet({
  title,
  note,
  songs,
  playingId,
  count,
  onRename,
  menuOf,
  onPlay,
  onEnqueue,
  onSave,
  onClear,
}: SongSetProps) {
  const [name, setName] = useState(title);
  const [isRenaming, setIsRenaming] = useState(false);
  const isEmpty = songs.length === 0;
  return (
    <section className={styles.set} aria-label={title}>
      {isRenaming ? (
        <form
          className={styles.save}
          onSubmit={(event) => {
            event.preventDefault();
            onRename?.(name);
            setName(name.trim() || title);
            setIsRenaming(false);
          }}
        >
          <input
            autoFocus
            type="text"
            maxLength={8}
            aria-label="这片叫什么"
            className={sheetStyles.field}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Word type="submit">改好了</Word>
        </form>
      ) : (
        <div className={styles.setHead}>
          <h3 className={sheetStyles.big}>{title}</h3>
          {onRename && <Word onClick={() => setIsRenaming(true)}>改名</Word>}
        </div>
      )}
      <p className="text-soft">
        {songs.length} 首，{note}
      </p>
      {count && (
        <BarSlider
          label="几首"
          min={Math.min(3, count.max)}
          max={count.max}
          value={Math.min(count.value, count.max)}
          display={`${Math.min(count.value, count.max)} 首`}
          onChange={count.onChange}
        />
      )}
      <div className={styles.acts}>
        <button
          type="button"
          className={sheetStyles.solid}
          disabled={isEmpty}
          onClick={() => onPlay()}
        >
          播放
        </button>
        <Word disabled={isEmpty} onClick={onEnqueue}>
          加到最后
        </Word>
        <Word onClick={onClear}>放开</Word>
      </div>
      <form
        className={styles.save}
        onSubmit={(event) => {
          event.preventDefault();
          onSave(name.trim() || title);
        }}
      >
        <input
          type="text"
          aria-label="歌单名"
          className={sheetStyles.field}
          value={isRenaming ? title : name}
          onChange={(event) => setName(event.target.value)}
        />
        <Word type="submit" disabled={isEmpty}>
          存成歌单
        </Word>
      </form>
      <div className={styles.songs} data-list>
        <VirtualList
          className="h-full"
          items={songs}
          itemHeight={70}
          getItemKey={(song) => song.id}
          renderItem={(song, index) => (
            <SongRow
              title={song.title}
              note={formatArtist(song.artist)}
              cover={song.cover}
              number={index + 1}
              current={song.id === playingId}
              song={song}
              menu={menuOf(song)}
              onClick={() => onPlay(song)}
            />
          )}
        />
      </div>
    </section>
  );
}
