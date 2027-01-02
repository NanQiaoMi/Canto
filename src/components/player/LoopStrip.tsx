"use client";

import React, { useEffect, useRef } from "react";
import { usePlaybackProgress } from "@/components/paper/PaperProgress";
import type { LoopPicking } from "@/hooks/useLoopPicking";
import { SHORTEST_LOOP, stopLoop } from "@/store/actions/loopActions";
import { useABLoopStore } from "@/store/abLoopStore";
import { formatTime } from "@/utils/formatTime";
import styles from "./LoopStrip.module.css";

/** 用正在放的地方当开头和结尾：不能在画面上指的时候（键盘、没有音频的歌）也选得了 */
function PickHere({ picking: { from, mark, finish } }: { picking: LoopPicking }) {
  const { currentTime } = usePlaybackProgress();
  if (from === null)
    return (
      <button type="button" onClick={() => mark(currentTime)} className="word-line">
        从正在放的地方开始
      </button>
    );
  return (
    <button
      type="button"
      disabled={Math.abs(currentTime - from) < SHORTEST_LOOP}
      onClick={() => finish(from, currentTime)}
      className="word-line"
    >
      到正在放的地方
    </button>
  );
}

const ASKS = {
  lines: ["点第一句", () => "再点最后一句"],
  groove: ["在线上拖一段", (at: string) => `从 ${at} 开始，再点结尾`],
  none: ["放到想循环的开头时点", (at: string) => `从 ${at} 开始`],
} as const;

interface LoopStripProps {
  picking: LoopPicking;
  /** 这首歌怎么选：点歌词、拖线，还是只能听着定 */
  way: keyof typeof ASKS;
  piece: { a: number; b: number } | null;
}

/** 歌词下面的一行：选到哪一步了，或者正在循环哪一段、第几遍 */
export function LoopStrip({ picking, way, piece }: LoopStripProps) {
  const round = useABLoopStore((state) => state.loopCount) + 1;
  const ref = useRef<HTMLDivElement>(null);
  const { isOn, from } = picking;

  // 刚按过的按钮没了，焦点接到这一行上，键盘才能接着走
  useEffect(() => {
    if (document.activeElement === document.body)
      ref.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [isOn, from]);

  const [first, second] = ASKS[way];
  return (
    <div ref={ref} data-stay className={styles.strip}>
      {isOn || !piece ? (
        <>
          <p role="status">{from === null ? first : second(formatTime(from))}</p>
          {way !== "lines" && <PickHere picking={picking} />}
          <button type="button" onClick={picking.cancel} className="word-line">
            取消
          </button>
        </>
      ) : (
        <>
          <p>
            <b>
              {formatTime(piece.a)} 到 {formatTime(piece.b)}
            </b>
            <span>第 {round} 遍</span>
          </p>
          <button type="button" onClick={picking.begin} className="word-line">
            重选<span className={styles.wide}>这一段</span>
          </button>
          <button type="button" onClick={stopLoop} className="word-line">
            不循环了
          </button>
        </>
      )}
    </div>
  );
}
