"use client";

import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePlaybackProgress } from "@/components/paper/PaperProgress";
import { Waiting } from "@/components/paper/Waiting";
import { useGroove } from "@/hooks/useGroove";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { groovePath, layoutRows, type Groove, type GrooveRow } from "@/lib/disc/groove";
import { scrubTime } from "@/lib/disc/scrub";
import { useAudioStore } from "@/store/audioStore";
import { usePanelStore } from "@/store/panelStore";
import { usePlayerStore } from "@/store/playerStore";
import type { Song } from "@/types/song";
import { formatTime } from "@/utils/formatTime";
import styles from "./SongGroove.module.css";

/** 窄屏上行距和时间栏都收紧 */
const NARROW = 440;
/** 时间提示放得下的宽度，再靠右就翻到线的左边 */
const PEEK_ROOM = 72;

interface Box {
  width: number;
  height: number;
}

const Line = React.memo(function Line({
  d,
  width,
  height,
  isNow,
}: Box & { d: string; isNow: boolean }) {
  return (
    <svg width={width} height={height} viewBox={`0 ${-height / 2} ${width} ${height}`}>
      <path d={d} data-now={isNow || undefined} />
    </svg>
  );
});

interface RowProps {
  groove: Groove;
  row: GrooveRow;
  /** 时间栏右边、整行的宽度 */
  width: number;
  /** 这一行放过了几分之几 */
  played: number;
  onSeek: (time: number) => void;
}

function Row({ groove, row, width, played, onSeek }: RowProps) {
  const { from, to, height, isNow } = row;
  const length = row.share * width;
  const [peek, setPeek] = useState<number | null>(null);
  const lineRef = useRef<HTMLSpanElement>(null);
  const d = useMemo(
    () => groovePath(groove, { from, to }, length, height * (isNow ? 0.37 : 0.31), isNow ? 7 : 4.6),
    [groove, from, to, length, height, isNow]
  );
  const shareAt = (clientX: number) => {
    const line = lineRef.current?.getBoundingClientRect();
    return line?.width ? Math.max(0, Math.min(1, (clientX - line.left) / line.width)) : 0;
  };
  const line = <Line d={d} width={length} height={height} isNow={isNow} />;
  // 两种颜色各露一半，往相反方向挪，分界就是放到的地方
  const shift = (share: number) => ({ transform: `translateX(${(share * 100).toFixed(3)}%)` });

  return (
    <button
      type="button"
      tabIndex={-1}
      title=""
      aria-label={`从 ${formatTime(from)} 开始放`}
      data-now={isNow || undefined}
      className={styles.row}
      style={{ height, transform: `translateY(${row.top.toFixed(1)}px)` }}
      onPointerMove={(event) => {
        if (event.pointerType === "mouse") setPeek(shareAt(event.clientX));
      }}
      onPointerLeave={() => setPeek(null)}
      // 读屏软件点下去没有位置，从这一行开头放
      onClick={(event) =>
        onSeek(from + (event.detail > 0 ? shareAt(event.clientX) : 0) * (to - from))
      }
    >
      <span className={styles.at}>{formatTime(from)}</span>
      <span ref={lineRef} className={styles.line} style={{ width: length }}>
        {played < 1 && (
          <span className={styles.half} style={shift(played)}>
            <span style={shift(-played)}>{line}</span>
          </span>
        )}
        {played > 0 && (
          <span className={`${styles.half} ${styles.printed}`} style={shift(played - 1)}>
            <span style={shift(1 - played)}>{line}</span>
          </span>
        )}
        {isNow && (
          <span className={styles.half} style={shift(played)}>
            <span className={styles.head} />
          </span>
        )}
        {peek !== null && (
          <span
            data-testid="groove-peek"
            className={styles.peek}
            data-flip={peek * length > width - PEEK_ROOM || undefined}
            style={{ left: `${peek * 100}%` }}
          >
            <b>{formatTime(from + peek * (to - from))}</b>
          </span>
        )}
      </span>
    </button>
  );
}

function Rows({ songId, groove, box }: { songId: string; groove: Groove; box: Box }) {
  const { currentTime } = usePlaybackProgress();
  const isPlaying = usePlaybackClock((state) => state.isPlaying);
  const scrub = scrubTime.use();
  const isLive = usePlayerStore((state) => state.currentSong?.id === songId);
  const seekTo = useAudioStore((state) => state.seekTo);
  // 声音已经换歌、画面还没换的那一瞬间，停在原来的地方
  const [heldTime, setHeldTime] = useState(isLive ? currentTime : 0);
  if (isLive && heldTime !== currentTime) setHeldTime(currentTime);
  const time = Math.min(groove.duration, scrub ?? heldTime);

  const isNarrow = box.width < NARROW;
  const rows = layoutRows(groove.duration, time, {
    height: box.height,
    minRow: isNarrow ? 44 : 58,
    maxRow: isNarrow ? 58 : 78,
  });
  const width = box.width - (isNarrow ? 40 : 48);
  return (
    <div
      className={styles.rows}
      data-narrow={isNarrow || undefined}
      data-moving={(isPlaying && scrub === null) || undefined}
    >
      {rows.map((row) => (
        <Row
          key={row.from}
          groove={groove}
          row={row}
          width={width}
          played={Math.max(0, Math.min(1, (time - row.from) / (row.to - row.from)))}
          onSeek={(to) => {
            if (isLive) seekTo(to);
          }}
        />
      ))}
    </div>
  );
}

const REASONS = {
  missing: "这首歌没有存在本机，画不出它的响度。",
  unreadable: "这个文件的声音读不出来，画不出它的响度。",
};

/** 没有歌词的歌：把唱片上那根线拉直，一行一行排开，点哪里就从哪里放。 */
export function SongGroove({ song }: { song: Song }) {
  const groove = useGroove(song.id);
  const openPanel = usePanelStore((state) => state.openPanel);
  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box>({ width: 0, height: 0 });
  // 不是本机的歌多半没有音频，先不占着位置等
  const reason = typeof groove === "string" ? REASONS[groove] : null;
  const isDrawing = groove ? reason === null : song.source === "local";

  useLayoutEffect(() => {
    const element = boxRef.current;
    if (!element) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element;
      setBox((old) => (old.width === width && old.height === height ? old : { width, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [isDrawing]);

  const ways = (
    <>
      <button type="button" onClick={() => openPanel("lyricsSearch")} className="word-line">
        搜索歌词
      </button>
      <button type="button" onClick={() => openPanel("lyricsImport")} className="word-line">
        手动导入
      </button>
    </>
  );
  if (!isDrawing) {
    return (
      <div className={styles.none}>
        <p>这首歌还没有歌词</p>
        <small>{reason}</small>
        <div className={styles.ways}>{ways}</div>
      </div>
    );
  }
  return (
    <div className={styles.groove}>
      <div ref={boxRef} className={styles.box}>
        {!groove && <Waiting className={styles.waiting}>正在听这首歌的响度</Waiting>}
        {groove && typeof groove !== "string" && box.width > 0 && (
          <Rows songId={song.id} groove={groove} box={box} />
        )}
      </div>
      <div className={styles.ways}>
        <p>这首歌还没有歌词</p>
        {ways}
      </div>
    </div>
  );
}
