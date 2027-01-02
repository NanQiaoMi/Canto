"use client";

import React, { useEffect, useRef, useState } from "react";
import { Word } from "@/components/paper/SideSheet";
import { Waiting } from "@/components/paper/Waiting";
import { usePreviewPlayer } from "@/hooks/usePreviewPlayer";
import { resolveAudioSourceBlob } from "@/lib/audio/audioSource";
import {
  fadeInAt,
  loadSongEdge,
  readPeaks,
  renderCrossfade,
  type CrossfadeCurveType,
} from "@/lib/audio/crossfadeRenderer";
import type { Song } from "@/types/song";
import styles from "./AudioTools.module.css";

export const MAX_OVERLAP = 20;
/** 画面上以前一首的结尾为 0，左右各画这么多秒 */
const VIEW = 22;
const PEAKS_PER_SECOND = 3;
/** 试听时重叠前后各多放几秒 */
const LEAD = 4;

interface Pair {
  from: AudioBuffer;
  to: AudioBuffer;
  fromPeaks: number[];
  toPeaks: number[];
}

/** 一列竖线：前一首朝上，后一首朝下，按淡出淡入的样子收窄 */
function barsPath(
  peaks: readonly number[],
  startAt: number,
  side: 1 | -1,
  volumeAt: (second: number) => number
): string {
  return peaks
    .map((peak, index) => {
      const second = startAt + (index + 0.5) / PEAKS_PER_SECOND;
      if (second < -VIEW || second > VIEW) return "";
      const height = Math.max(0.6, peak * volumeAt(second) * 46);
      const base = 50 - side * 1.5;
      return `M${(second + VIEW).toFixed(2)} ${base}V${(base - side * height).toFixed(1)}`;
    })
    .join("");
}

/** 还没选歌时只画音量怎么变 */
function fadeLine(side: 1 | -1, volumeAt: (second: number) => number): string {
  return Array.from({ length: VIEW * 4 + 1 }, (_, index) => {
    const second = index / 2 - VIEW;
    const y = 50 - side * volumeAt(second) * 34;
    return `${index ? "L" : "M"}${index / 2} ${y.toFixed(1)}`;
  }).join("");
}

interface CrossfadeStageProps {
  from?: Song;
  to?: Song;
  duration: number;
  curveType: CrossfadeCurveType;
  active: boolean;
  onDuration: (seconds: number) => void;
}

/** 两首的波形叠在一起：拖动改叠多长，放开就听 */
export function CrossfadeStage({
  from,
  to,
  duration,
  curveType,
  active,
  onDuration,
}: CrossfadeStageProps) {
  const pairKey = from && to ? `${from.id}|${to.id}` : "";
  const [loaded, setLoaded] = useState<{ key: string; pair?: Pair; error?: string } | null>(null);
  const [draft, setDraft] = useState<number | null>(null);
  const preview = usePreviewPlayer(active && pairKey !== "");
  const drag = useRef<{ x: number; duration: number; width: number } | null>(null);
  const keyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!from || !to) return;
    let isStale = false;
    const load = async (): Promise<{ pair?: Pair; error?: string }> => {
      try {
        const [fromSource, toSource] = await Promise.all([
          resolveAudioSourceBlob(from),
          resolveAudioSourceBlob(to),
        ]);
        const [end, start] = await Promise.all([
          loadSongEdge(fromSource.blob, "end", VIEW + LEAD),
          loadSongEdge(toSource.blob, "start", VIEW + MAX_OVERLAP),
        ]);
        return {
          pair: {
            from: end,
            to: start,
            fromPeaks: readPeaks(end, PEAKS_PER_SECOND),
            toPeaks: readPeaks(start, PEAKS_PER_SECOND),
          },
        };
      } catch (error) {
        return { error: error instanceof Error ? error.message : "读不懂这两个文件" };
      }
    };
    void load().then((result) => {
      if (!isStale) setLoaded({ key: pairKey, ...result });
    });
    return () => {
      isStale = true;
    };
    // 换了一对才重新读；歌的其他信息变了不用
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairKey]);

  useEffect(
    () => () => {
      if (keyTimer.current) clearTimeout(keyTimer.current);
    },
    []
  );

  const current = loaded?.key === pairKey ? loaded : null;
  const pair = current?.pair;
  const longest = pair
    ? Math.max(
        1,
        Math.min(MAX_OVERLAP, Math.floor(pair.from.duration), Math.floor(pair.to.duration))
      )
    : MAX_OVERLAP;
  const overlap = Math.min(draft ?? duration, longest);

  const listen = async (seconds: number) => {
    if (!pair) return;
    const blob = await renderCrossfade(pair.from, pair.to, {
      durationSeconds: seconds,
      curveType,
      leadSeconds: LEAD,
    });
    await preview.play(pairKey, blob);
  };

  const release = () => {
    if (!drag.current) return;
    drag.current = null;
    if (draft === null) return;
    setDraft(null);
    onDuration(overlap);
    void listen(overlap);
  };

  const fade = (second: number) =>
    fadeInAt(curveType, Math.max(0, Math.min(1, (second + overlap) / overlap)));
  const isPlaying = preview.playingKey !== null;
  const lead = pair ? Math.min(LEAD, pair.from.duration - overlap) : 0;
  const headAt = VIEW - overlap - lead + preview.seconds;

  return (
    <div className={styles.stage} data-tool-stage>
      <div className={styles.who}>
        <span title={from?.title}>{from?.title ?? "前一首的结尾"}</span>
        <span title={to?.title}>{to?.title ?? "后一首的开头"}</span>
      </div>
      <div
        className={styles.join}
        data-still={pair ? undefined : ""}
        data-join
        // 不让浏览器把焦点抢回去：拖完接着按方向键要能用
        onMouseDown={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          if (!pair || event.button !== 0) return;
          const { width } = event.currentTarget.getBoundingClientRect();
          drag.current = { x: event.clientX, duration: overlap, width };
          event.currentTarget.setPointerCapture?.(event.pointerId);
          event.currentTarget.querySelector("input")?.focus({ preventScroll: true });
        }}
        onPointerMove={(event) => {
          const held = drag.current;
          if (!held) return;
          // 往左拖，后一首进来得更早，叠得更长
          const moved = ((held.x - event.clientX) / held.width) * VIEW * 2;
          const next = Math.max(1, Math.min(longest, Math.round(held.duration + moved)));
          if (next !== overlap) {
            preview.stop();
            setDraft(next);
          }
        }}
        onPointerUp={release}
        onPointerCancel={() => {
          drag.current = null;
          setDraft(null);
        }}
      >
        <svg viewBox={`0 0 ${VIEW * 2} 100`} preserveAspectRatio="none" aria-hidden="true">
          {pair && (
            <>
              <rect x={VIEW - overlap} y="0" width={overlap} height="100" className={styles.over} />
              <path
                data-wave="from"
                d={barsPath(pair.fromPeaks, -pair.from.duration, 1, (second) => 1 - fade(second))}
              />
              <path data-wave="to" d={barsPath(pair.toPeaks, -overlap, -1, fade)} />
              {[VIEW - overlap, VIEW].map((x) => (
                <line key={x} x1={x} x2={x} y1="0" y2="100" className={styles.mark} />
              ))}
              {isPlaying && (
                <line x1={headAt} x2={headAt} y1="0" y2="100" className={styles.head} />
              )}
            </>
          )}
          {!pair && (
            <>
              <path data-fade d={fadeLine(1, (second) => 1 - fade(second))} />
              <path data-fade d={fadeLine(-1, fade)} />
            </>
          )}
          <line x1="0" x2={VIEW * 2} y1="50" y2="50" className={styles.mark} />
        </svg>
        {pair && (
          <input
            type="range"
            // 和拖动同一个方向：往左是叠得更长
            dir="rtl"
            aria-label="两首叠多久"
            aria-valuetext={`${overlap} 秒`}
            min={1}
            max={longest}
            value={overlap}
            onChange={(event) => {
              const next = Number(event.currentTarget.value);
              onDuration(next);
              preview.stop();
              if (keyTimer.current) clearTimeout(keyTimer.current);
              // 连着按方向键时等停下来再放
              keyTimer.current = setTimeout(() => void listen(next), 450);
            }}
          />
        )}
      </div>
      <div className={styles.act}>
        {pair ? (
          <>
            <b>叠 {overlap} 秒</b>
            <Word onClick={() => (isPlaying ? preview.stop() : void listen(overlap))}>
              {isPlaying ? "别放了" : "听一下"}
            </Word>
            <span>左右拖动改长短，放开就能听。</span>
          </>
        ) : current?.error ? (
          <p role="alert">这两首读不出来：{current.error}。换两首试试。</p>
        ) : pairKey ? (
          <Waiting>正在读这两首</Waiting>
        ) : (
          <p>选两首歌，就能看到前一首怎么接到后一首。</p>
        )}
      </div>
    </div>
  );
}
