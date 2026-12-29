"use client";

import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { EngravedDisc } from "@/components/paper/EngravedDisc";
import { usePlaybackProgress } from "@/components/paper/PaperProgress";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { playTactileTick } from "@/lib/audio/tactileSound";
import { peekListeningHistory } from "@/lib/stats/listeningHistory";
import type { Song } from "@/types/song";
import { formatTime } from "@/utils/formatTime";
import { backFacts, LABEL_RADIUS, recordProgress, ringAt, ringsOf } from "./recordFacts";
import type { ShelfRecordItem } from "./shelfSections";
import { useSpineInk } from "./useSpineInk";
import styles from "./RecordShelf.module.css";

/** 抽出来的那张现在的状态；正在放回去的没有 */
export interface RecordPlayback {
  songs: Song[];
  currentSongId?: string;
  isSpinning: boolean;
  /** 正在从头到尾放这一张 */
  isLoaded: boolean;
  onPlaySong: (song: Song) => void;
}

/**
 * 唱片上的圈：一圈一首歌。鼠标指着看歌名，点一下就放；
 * 手指按住左右滑，松手放停在的那一首；键盘用方向键换圈，回车放。
 */
function Rings({ songs, currentSongId, onPlaySong }: Omit<RecordPlayback, "isSpinning">) {
  const rings = useMemo(() => ringsOf(songs), [songs]);
  const [pointed, setPointed] = useState<{
    index: number;
    /** 歌名挂在整张封套上，不被封面和旁边的字盖住 */
    host: HTMLElement;
    right: number;
    bottom: number;
  } | null>(null);
  if (rings.length === 0) return null;
  const playing = rings.findIndex(({ song }) => song.id === currentSongId);
  /** 指到一圈：x、y 是歌名该指着的地方（窗口里的位置） */
  const show = (svg: SVGSVGElement, index: number, x: number, y: number) => {
    const host = svg.closest<HTMLElement>("[data-sleeve]");
    if (index < 0 || !host) return setPointed(null);
    const frame = host.getBoundingClientRect();
    setPointed({ index, host, right: frame.right - x + 12, bottom: frame.bottom - y + 12 });
  };
  /** 键盘选到一圈：歌名指着这圈的最右边 */
  const showRing = (svg: SVGSVGElement, index: number) => {
    const box = svg.getBoundingClientRect();
    const { outer, inner } = rings[index];
    const x = box.left + (box.width * (50 + (outer + inner) / 2)) / 100;
    show(svg, index, x, box.top + box.height / 2);
  };
  const playRing = (index: number) => {
    playTactileTick({ type: "snap" });
    onPlaySong(rings[index].song);
  };
  const handleKeyDown = (event: React.KeyboardEvent<SVGSVGElement>) => {
    const { key, currentTarget } = event;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const at = pointed?.index ?? Math.max(0, playing);
    if (key === "Enter" || key === " ") playRing(at);
    else if (key === "ArrowRight" || key === "ArrowDown")
      showRing(currentTarget, Math.min(rings.length - 1, at + 1));
    else if (key === "ArrowLeft" || key === "ArrowUp") showRing(currentTarget, Math.max(0, at - 1));
    else if (key === "Home") showRing(currentTarget, 0);
    else if (key === "End") showRing(currentTarget, rings.length - 1);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };
  const point = (event: React.PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const distance = (Math.hypot(x - box.width / 2, y - box.height / 2) / box.width) * 100;
    // 左半张压在封套下面
    const index = x < box.width / 2 ? -1 : ringAt(rings, distance);
    show(event.currentTarget, index, event.clientX, event.clientY);
    return index;
  };
  const ringLine = (index: number, className: string) => {
    const { outer, inner } = rings[index];
    return (
      <circle
        cx="50"
        cy="50"
        r={(outer + inner) / 2}
        strokeWidth={outer - inner}
        className={className}
      />
    );
  };
  const song = pointed && rings[pointed.index]?.song;
  return (
    <>
      <svg
        viewBox="0 0 100 100"
        className={styles.rings}
        data-pointed={song ? "" : undefined}
        data-rings={rings.length}
        role="slider"
        tabIndex={0}
        aria-label="唱片上的歌，方向键换一首，回车放"
        aria-valuemin={1}
        aria-valuemax={rings.length}
        aria-valuenow={(pointed?.index ?? Math.max(0, playing)) + 1}
        aria-valuetext={rings[pointed?.index ?? Math.max(0, playing)]?.song.title}
        onKeyDown={handleKeyDown}
        onFocus={(event) => {
          const svg = event.currentTarget;
          if (svg.matches(":focus-visible")) showRing(svg, Math.max(0, playing));
        }}
        onBlur={() => setPointed(null)}
        onPointerDown={(event) => {
          if (event.pointerType !== "mouse")
            event.currentTarget.setPointerCapture?.(event.pointerId);
          point(event);
        }}
        onPointerMove={point}
        onPointerLeave={() => setPointed(null)}
        onPointerCancel={() => setPointed(null)}
        onPointerUp={(event) => {
          const index = event.button === 0 ? point(event) : -1;
          if (event.pointerType !== "mouse") setPointed(null);
          if (index < 0) return;
          playRing(index);
        }}
      >
        {playing >= 0 && ringLine(playing, styles.playing)}
        {pointed && song && ringLine(pointed.index, styles.pointed)}
        {rings.slice(0, -1).map(({ inner }, index) => (
          <circle key={index} cx="50" cy="50" r={inner} className={styles.gap} />
        ))}
      </svg>
      {pointed &&
        song &&
        createPortal(
          <span
            aria-hidden="true"
            className={styles.ringName}
            style={{ right: pointed.right, bottom: pointed.bottom }}
          >
            <b>{song.title}</b>
            {song.duration > 0 && formatTime(song.duration)}
          </span>,
          pointed.host
        )}
    </>
  );
}

/** 片心纸上的数字：一共几首。左半边压在封套下面，所以印在右边 */
function CentreLabel({ count }: { count: number }) {
  const text = String(count);
  return (
    <svg viewBox="0 0 100 100" className={styles.label} aria-hidden="true">
      <circle cx="50" cy="50" r={LABEL_RADIUS} />
      <text x="58.5" y="50" fontSize={text.length < 3 ? 11 : text.length === 3 ? 8 : 6}>
        {text}
      </text>
    </svg>
  );
}

/** 封套和滑出来的半张唱片。点封面翻到背面 */
export function Sleeve({
  item,
  playback,
}: {
  item: ShelfRecordItem;
  playback: RecordPlayback | null;
}) {
  const { covers, title, count } = item;
  const songs = playback?.songs ?? item.songs;
  const ink = useSpineInk(item);
  const [isBack, setIsBack] = useState(false);
  const facts = useMemo(
    () => (isBack ? backFacts(songs, peekListeningHistory()) : []),
    [isBack, songs]
  );
  return (
    <div data-sleeve className={styles.art} style={ink as React.CSSProperties}>
      <div className={styles.vinyl}>
        <EngravedDisc
          className={playback?.isSpinning ? `${styles.disc} ${styles.spinning}` : styles.disc}
          song={{ id: `shelf-${item.id}`, cover: covers[0], title, artist: item.songs[0]?.artist }}
        />
        {!item.song && <CentreLabel count={playback?.songs.length || count} />}
        {playback && !item.song && <Rings {...playback} />}
      </div>
      <div className={styles.flip} data-back={isBack || undefined}>
        <div
          className={styles.sleeve}
          data-grid={covers.length > 1 || undefined}
          aria-hidden="true"
        >
          {covers.length > 0 ? (
            covers.map((cover) => (
              <span key={cover}>
                <CoverImage src={cover} alt="" sizes="400px" className="object-cover" />
              </span>
            ))
          ) : (
            <b>{title}</b>
          )}
        </div>
        <div className={styles.back} role="status">
          {isBack && facts.length === 0 && <p>这张的曲目还没读到，没有可写的。</p>}
          {facts.map(({ big, small }) => (
            <p key={small}>
              <b>{big}</b>
              {small}
            </p>
          ))}
        </div>
      </div>
      <button
        type="button"
        className={styles.turn}
        aria-label={isBack ? "翻回封面" : "翻到背面"}
        title={isBack ? "翻回封面" : "翻到背面"}
        onClick={() => {
          playTactileTick({ type: "snap" });
          setIsBack(!isBack);
        }}
      />
    </div>
  );
}

/** 整张放到哪里。时间一直在变，单独订阅，不牵动整个架子 */
export function RecordProgress({ songs, currentSongId, isLoaded }: Partial<RecordPlayback>) {
  return isLoaded && songs && currentSongId ? (
    <Progress songs={songs} currentSongId={currentSongId} />
  ) : null;
}
function Progress({ songs, currentSongId }: { songs: Song[]; currentSongId: string }) {
  const { currentTime } = usePlaybackProgress();
  const share = recordProgress(songs, currentSongId, currentTime);
  const index = songs.findIndex(({ id }) => id === currentSongId);
  return (
    <div
      className={styles.whole}
      role="img"
      aria-label={`整张放到第 ${index + 1} 首，共 ${songs.length} 首`}
      style={{ "--share": share.toFixed(4) } as React.CSSProperties}
    />
  );
}
