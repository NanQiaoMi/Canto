"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePlaybackProgress } from "@/components/paper/PaperProgress";
import { useDiscScrub } from "@/hooks/useDiscScrub";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { BLANK_PATH, drawIn, isNewDisc, type DrawIn } from "@/lib/disc/drawIn";
import { gapFor } from "@/lib/disc/engrave";
import { scrubTime } from "@/lib/disc/scrub";
import { putOnTurntable, setTurning } from "@/lib/disc/turntable";
import { whenScreenSettled } from "@/lib/theme/screenChange";
import {
  engraveDisc,
  listenForDisc,
  peekDisc,
  peekSimilarDisc,
  registerStageDisc,
  type DiscSize,
  type DiscSong,
  type EngravedDisc as Engraved,
} from "@/services/discEngraver";
import { usePlayerStore } from "@/store/playerStore";
import { formatTime } from "@/utils/formatTime";
import styles from "./EngravedDisc.module.css";

/** 再大的屏幕也只刻到这么细 */
const MAX_PIXELS = 1600;
/** 先让起播站稳，再去听这首歌的响度 */
const LISTEN_AFTER_MS = 1200;

export interface EngravedDiscProps {
  song: DiscSong;
  /** 读屏用的名字；不传就当作装饰 */
  label?: string;
  /**
   * stage：正在播的大唱片，用全站色块，颜色印到播放到的地方，线随声音抖动；
   * 不传：小唱片，整张印满它自己封面的颜色。
   */
  stage?: boolean;
  /** 大唱片整张印满，不表示进度（全屏歌词） */
  full?: boolean;
  /** 滚到附近才刻，离远了就腾出内存（唱片墙） */
  lazy?: boolean;
  className?: string;
}

/** 还没播到的部分是纸色。面积和线的长度成正比，所以半径按平方根缩 */
function Unprinted() {
  const { currentTime, duration } = usePlaybackProgress();
  const scrub = scrubTime.use();
  const played = duration > 0 ? Math.min(1, (scrub ?? currentTime) / duration) : 0;
  return (
    <span
      className={styles.unprinted}
      data-held={scrub !== null || undefined}
      style={{ transform: `scale(${Math.sqrt(1 - played).toFixed(4)})` }}
    />
  );
}

/** 播放时转起来，暂停时慢慢停下 */
function Turntable({ id, disc }: { id: string; disc: React.RefObject<HTMLElement | null> }) {
  const isPlaying = usePlaybackClock((state) => state.isPlaying);
  useEffect(() => setTurning(isPlaying), [isPlaying]);
  useLayoutEffect(() => (disc.current ? putOnTurntable(disc.current, id) : undefined), [disc, id]);
  return null;
}

/** 抓着边缘转来快退快进，中间写着转到了哪儿 */
function Scrub({ id, disc }: { id: string; disc: React.RefObject<HTMLElement | null> }) {
  const isLoaded = usePlayerStore((state) => state.currentSong?.id === id);
  useDiscScrub(disc, isLoaded);
  const time = scrubTime.use();
  if (!isLoaded || time === null) return null;
  return (
    <span className={styles.time} aria-hidden="true">
      {formatTime(time)}
    </span>
  );
}

/** 一首歌的唱片：一根线刻出它的封面（画法见 lib/disc/engrave.ts） */
export function EngravedDisc({
  song: { id, cover, title, artist },
  label,
  stage = false,
  full = false,
  lazy = false,
  className = "",
}: EngravedDiscProps) {
  const rootRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const blankRef = useRef<SVGSVGElement>(null);
  const drawRef = useRef<DrawIn | null>(null);
  const [size, setSize] = useState<DiscSize | null>(null);
  const [field, setField] = useState<string>();
  const [isNear, setIsNear] = useState(!lazy);

  useEffect(() => {
    const root = rootRef.current;
    if (!lazy || !root || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => setIsNear(entries.at(-1)!.isIntersecting),
      { rootMargin: "400px 0px" }
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, [lazy]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      const width = root.clientWidth;
      if (width === 0) return;
      const pixels = Math.min(MAX_PIXELS, Math.round((width * window.devicePixelRatio) / 8) * 8);
      const next = { size: pixels, gap: (gapFor(width) * pixels) / width };
      setSize((old) => (old?.size === next.size ? old : next));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    // 拖动窗口时先拉伸旧图，停下来再重刻
    let timer: ReturnType<typeof setTimeout>;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(measure, 160);
    });
    observer.observe(root);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (stage && size) return registerStageDisc(size);
  }, [stage, size]);

  // 没见过的歌先盖一张空白，下面刻好了再从外圈向里露出来
  useLayoutEffect(() => {
    if (!stage || !blankRef.current || !isNewDisc(id)) return;
    const draw = drawIn(blankRef.current);
    drawRef.current = draw;
    return () => {
      drawRef.current = null;
      draw?.cancel();
    };
  }, [stage, id]);

  // 刻好的在绘制前就画上，换歌的斜扫才拍得到新唱片
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !size) return;
    if (!isNear) {
      canvas.width = 0;
      return;
    }
    let alive = true;
    const song = { id, cover, title, artist };
    const show = (disc: Engraved | null) => {
      if (!alive) return;
      const context = disc && canvas.getContext("2d");
      if (!disc || !context) {
        // 刻不出来就留素面唱片，不能留着上一首的画
        canvas.width = 0;
        return;
      }
      canvas.width = disc.bitmap.width;
      canvas.height = disc.bitmap.height;
      context.drawImage(disc.bitmap, 0, 0);
      setField(disc.field.join(" "));
    };
    const ready = peekDisc(song, size);
    if (ready) {
      show(ready);
      drawRef.current?.start();
    } else {
      const stand = stage ? peekSimilarDisc(song) : null;
      show(stand);
      void engraveDisc(song, size).then(async (disc) => {
        // 斜扫到一半时贴大图会顿一下；空白正盖着，等它扫完也看不出来
        if (stand || drawRef.current) await whenScreenSettled();
        show(disc);
        if (alive) drawRef.current?.start(true);
      });
    }
    if (!stage) {
      return () => {
        alive = false;
      };
    }
    const timer = setTimeout(async () => {
      if ((await listenForDisc(id)) && alive) show(await engraveDisc(song, size));
    }, LISTEN_AFTER_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id, cover, title, artist, size, stage, isNear]);

  return (
    <span
      ref={rootRef}
      className={`${styles.disc} ${className}`}
      data-stage={stage || undefined}
      data-full={full || undefined}
      style={!stage && field ? ({ "--disc": field } as React.CSSProperties) : undefined}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {stage && !full && <Unprinted key={id} />}
      <canvas ref={canvasRef} />
      {stage && (
        <svg
          ref={blankRef}
          viewBox="0 0 100 100"
          className={styles.blank}
          data-full={full || undefined}
        >
          <path d={BLANK_PATH} />
        </svg>
      )}
      {stage && <Turntable id={id} disc={canvasRef} />}
      {stage && <Scrub id={id} disc={rootRef} />}
    </span>
  );
}
