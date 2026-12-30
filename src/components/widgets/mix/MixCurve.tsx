"use client";

import React, { useEffect, useRef, useState } from "react";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { fillLevels, moveItem, type SongLevel } from "@/lib/mix/mixShape";
import type { Song } from "@/types/song";
import styles from "./Mix.module.css";

/** 移动这么多像素才算拖，不到就是选中 */
const DRAG_PX = 6;
/** 线下面的刻线有多密 */
const LINES = 130;

const topOf = (level: number) => 90 - level * 74;
const ease = (t: number) => t * t * (3 - 2 * t);
const leftOf = (index: number, count: number) => ((index + 0.5) / count) * 100;

/** 两首之间平滑过去；头尾照旧平着伸出去 */
function heightAt(x: number, tops: readonly number[]): number {
  const at = (x / 100) * tops.length - 0.5;
  const index = Math.max(0, Math.min(tops.length - 1, Math.floor(at)));
  const next = Math.min(tops.length - 1, index + 1);
  const part = Math.max(0, Math.min(1, at - index));
  return tops[index] + (tops[next] - tops[index]) * ease(part);
}

function Engraving({ tops }: { tops: readonly number[] }) {
  const xs = Array.from({ length: LINES }, (_, i) => ((i + 0.5) / LINES) * 100);
  const line = xs.map((x, i) => `${i ? "L" : "M"}${x} ${heightAt(x, tops)}`).join("");
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path className={styles.lines} d={xs.map((x) => `M${x} 100V${heightAt(x, tops)}`).join("")} />
      <path className={styles.crest} d={line} />
    </svg>
  );
}

/** 还没排：先照「有劲」那根滑块画一条平的 */
export function MixPreview({ seed, energy }: { seed: Song | null; energy: number }) {
  return (
    <div className={sheetStyles.scene}>
      <b className={sheetStyles.big}>{seed ? `从《${seed.title}》开始` : "先选第一首"}</b>
      <p className="mt-1">排好后，这里画出哪里安静、哪里有劲。</p>
      <div className={styles.curve}>
        <Engraving tops={[topOf(energy)]} />
      </div>
    </div>
  );
}

interface MixCurveProps {
  songs: Song[];
  levels: SongLevel[];
  bpmOf: (song: Song) => number | undefined;
  onMove: (from: number, to: number) => void;
  onPlay: (index: number) => void;
}

const levelText = ({ kind, level }: SongLevel): string => {
  if (level === null) return "不知道多带劲";
  return `${kind === "guess" ? "估计有劲" : "有劲"} ${Math.round(level * 100)}%`;
};

/** 一组歌的起伏线：越高越有劲。左右拖动换位置，键盘左右键选、Alt 加左右键挪 */
export function MixCurve({ songs, levels, bpmOf, onMove, onPlay }: MixCurveProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const press = useRef<{ index: number; x: number } | null>(null);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ from: number; to: number; x: number } | null>(null);
  const [said, setSaid] = useState("");

  const count = songs.length;
  const original = songs.map((song, index) => ({ song, level: levels[index] }));
  const shown = drag ? moveItem(original, drag.from, drag.to) : original;
  const tops = fillLevels(shown.map(({ level }) => level)).map(topOf);
  const chosen = Math.max(
    0,
    songs.findIndex(({ id }) => id === chosenId)
  );

  const cancel = () => {
    press.current = null;
    setDrag(null);
  };
  const isDragging = drag !== null;
  useEffect(() => {
    if (!isDragging) return;
    // 拖到一半按 Esc：只放弃这次拖动，不关面板
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      cancel();
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isDragging]);

  const focusOn = (id: string) =>
    boxRef.current
      ?.querySelector<HTMLElement>(`[data-mix-id="${CSS.escape(id)}"]`)
      ?.focus({ preventScroll: true });

  const percentAt = (clientX: number) => {
    const { left, width } = boxRef.current!.getBoundingClientRect();
    return Math.max(0, Math.min(100, ((clientX - left) / (width || 1)) * 100));
  };
  const indexAt = (percent: number) => Math.min(count - 1, Math.floor((percent / 100) * count));

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= count) return;
    onMove(from, to);
    setSaid(`${songs[from].title}，移到第 ${to + 1} 首`);
  };

  const now = original[chosen];
  const bpm = bpmOf(now.song);
  const hasGuess = levels.some(({ kind }) => kind === "guess");
  const hasNone = levels.some(({ kind }) => kind === "none");

  return (
    <section aria-label="这一组的起伏" className={sheetStyles.scene}>
      <div className={styles.caption}>
        <div>
          <b className={styles.name}>
            {chosen + 1} {now.song.title}
          </b>
          <span>
            {formatArtist(now.song.artist)}，{levelText(now.level)}
            {bpm ? `，${Math.round(bpm)} 拍` : ""}
          </span>
        </div>
        <Word onClick={() => onPlay(chosen)}>从这首放</Word>
      </div>
      <div
        ref={boxRef}
        role="group"
        aria-label="左右键选一首，按住 Alt 再按左右键挪位置"
        data-turns-sideways=""
        data-dragging={isDragging || undefined}
        data-takes-escape={isDragging ? "drag" : undefined}
        className={styles.curve}
        style={{ "--count": count } as React.CSSProperties}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          const index = indexAt(percentAt(event.clientX));
          press.current = { index, x: event.clientX };
          setChosenId(songs[index].id);
          event.currentTarget.setPointerCapture?.(event.pointerId);
          // 焦点落在选中的那首上，拖完接着按方向键能用
          event.preventDefault();
          focusOn(songs[index].id);
        }}
        onPointerMove={(event) => {
          const at = press.current;
          if (!at || (!drag && Math.abs(event.clientX - at.x) < DRAG_PX)) return;
          const x = percentAt(event.clientX);
          setDrag({ from: at.index, to: indexAt(x), x });
        }}
        onPointerUp={() => {
          press.current = null;
          setDrag(null);
          if (drag) move(drag.from, drag.to);
        }}
        onPointerCancel={cancel}
        onKeyDown={(event) => {
          const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
          if (!way) return;
          event.preventDefault();
          if (event.altKey) return move(chosen, chosen + way);
          const next = songs[chosen + way];
          if (!next) return;
          setChosenId(next.id);
          focusOn(next.id);
        }}
      >
        <Engraving tops={tops} />
        {shown.map(({ song, level }, index) => {
          const isHeld = drag !== null && original[drag.from].song === song;
          return (
            <button
              key={song.id}
              type="button"
              data-mix-id={song.id}
              data-kind={level.kind}
              data-held={isHeld || undefined}
              tabIndex={song === now.song ? 0 : -1}
              aria-current={song === now.song || undefined}
              aria-label={`第 ${index + 1} 首，${song.title}，${levelText(level)}`}
              style={{
                left: `${isHeld ? drag.x : leftOf(index, count)}%`,
                top: `${tops[index]}%`,
              }}
              onFocus={() => setChosenId(song.id)}
            >
              <CoverImage src={song.cover} alt="" size="sm" sizes="48px" className="object-cover" />
            </button>
          );
        })}
      </div>
      <p className={styles.legend}>
        越高越有劲，左右拖动换位置。
        {hasGuess && "虚线框的是按曲风和歌词估的。"}
        {hasNone && "淡的是还不知道的。"}
      </p>
      <span role="status" className="sr-only">
        {said}
      </span>
    </section>
  );
}
