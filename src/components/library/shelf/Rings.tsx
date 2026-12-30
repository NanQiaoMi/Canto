"use client";

import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { playTactileTick } from "@/lib/audio/tactileSound";
import type { Song } from "@/types/song";
import { formatTime } from "@/utils/formatTime";
import { ringAt, ringsOf } from "./recordFacts";
import styles from "./ShelfStage.module.css";

interface RingsProps {
  songs: Song[];
  currentSongId?: string;
  /** 鼠标正指着曲目里的这一首，它的圈也亮 */
  pointedSongId: string | null;
  onPoint: (songId: string | null) => void;
  onPlaySong: (song: Song) => void;
}

/**
 * 唱片上的圈：一圈一首歌。鼠标指着看歌名，点一下就放；
 * 手指按住左右滑，松手放停在的那一首；键盘用方向键换圈，回车放。
 */
export function Rings({ songs, currentSongId, pointedSongId, onPoint, onPlaySong }: RingsProps) {
  const rings = useMemo(() => ringsOf(songs), [songs]);
  const [pointed, setPointed] = useState<{
    index: number;
    /** 歌名挂在整个展台上，不被唱片的边裁掉 */
    host: HTMLElement;
    right: number;
    bottom: number;
  } | null>(null);
  if (rings.length === 0) return null;
  const playing = rings.findIndex(({ song }) => song.id === currentSongId);
  const hinted = pointed ? -1 : rings.findIndex(({ song }) => song.id === pointedSongId);

  const leave = () => {
    setPointed(null);
    onPoint(null);
  };
  /** 指到一圈：x、y 是歌名该指着的地方（窗口里的位置） */
  const show = (svg: SVGSVGElement, index: number, x: number, y: number) => {
    const host = svg.closest<HTMLElement>("[data-sleeve]");
    if (index < 0 || !host) return leave();
    const frame = host.getBoundingClientRect();
    // 靠上、靠左的圈，歌名往里让，不跑出展台
    setPointed({
      index,
      host,
      right: Math.max(0, Math.min(frame.right - x + 12, frame.width - 250)),
      bottom: Math.min(frame.bottom - y + 12, frame.height - 34),
    });
    onPoint(rings[index].song.id);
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
    const index = ringAt(rings, distance);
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
        onBlur={leave}
        onPointerDown={(event) => {
          if (event.pointerType !== "mouse")
            event.currentTarget.setPointerCapture?.(event.pointerId);
          point(event);
        }}
        onPointerMove={point}
        onPointerLeave={leave}
        onPointerCancel={leave}
        onPointerUp={(event) => {
          const index = event.button === 0 ? point(event) : -1;
          if (event.pointerType !== "mouse") leave();
          if (index < 0) return;
          playRing(index);
        }}
      >
        {playing >= 0 && ringLine(playing, styles.playing)}
        {pointed && song && ringLine(pointed.index, styles.pointed)}
        {hinted >= 0 && ringLine(hinted, styles.pointed)}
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
