"use client";

import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useGrooveTime } from "@/components/paper/grooveTime";
import { Waiting } from "@/components/paper/Waiting";
import { useGroove } from "@/hooks/useGroove";
import { groovePath, layoutRows, timeInRows, type Groove, type GrooveRow } from "@/lib/disc/groove";
import { SHORTEST_LOOP } from "@/store/actions/loopActions";
import { usePanelStore } from "@/store/panelStore";
import type { Song } from "@/types/song";
import { formatTime } from "@/utils/formatTime";
import styles from "./SongGroove.module.css";

/** 窄屏上行距和时间栏都收紧 */
const NARROW = 440;
/** 时间提示放得下的宽度，再靠右就翻到线的左边 */
const PEEK_ROOM = 72;

interface Piece {
  a: number;
  b: number;
}
interface GroovePicking {
  /** 已经定下的那一头 */
  from: number | null;
  mark: (time: number) => void;
  finish: (from: number, to: number) => void;
}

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
  /** 要循环的一段在这一行里占哪一截（0–1）；这一行没有就是 null，没在循环就不传 */
  cut?: { from: number; to: number } | null;
  onSeek: (time: number) => void;
}

function Row({ groove, row, width, played, cut, onSeek }: RowProps) {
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
      data-dim={cut !== undefined || undefined}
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
        {cut && (
          <span
            data-testid="loop-block"
            className={styles.block}
            style={{ clipPath: `inset(9% ${(1 - cut.to) * 100}% 9% ${cut.from * 100}%)` }}
          >
            {line}
          </span>
        )}
        {isNow && (
          <span className={`${styles.half} ${styles.needle}`} style={shift(played)}>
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

interface PostProps {
  end: "a" | "b";
  time: number;
  rows: GrooveRow[];
  width: number;
  /** 还在选的时候只是标记；循环起来以后能拖、能用方向键挪 */
  onMove?: (time: number, isDone: boolean) => void;
  limits: [number, number];
  timeAt: (event: React.PointerEvent) => number;
}

/** 一段的开头或结尾：一根竖线，带着时间 */
function Post({ end, time, rows, width, onMove, limits, timeAt }: PostProps) {
  const row = rows.find((item) => (end === "a" ? time < item.to : time <= item.to)) ?? rows.at(-1)!;
  const x = ((time - row.from) / (row.to - row.from)) * row.share * width;
  const within = (at: number) => Math.max(limits[0], Math.min(limits[1], at));
  const dragged = useRef<number | null>(null);
  const style = {
    left: `calc(var(--at) + ${x.toFixed(1)}px)`,
    height: row.height,
    transform: `translateY(${row.top.toFixed(1)}px)`,
  };
  const label = <b>{formatTime(time)}</b>;
  const shape = {
    "data-end": end,
    "data-flip": (end === "a" && width - x < 50) || undefined,
    // 第一行上面是「歌词设置」，时间写在线的外侧；外侧放不下才写进色块里
    "data-beside": end === "a" && row === rows[0] ? (x < 50 ? "in" : "out") : undefined,
  };
  if (!onMove)
    return (
      <span aria-hidden="true" {...shape} className={styles.post} style={style}>
        {label}
      </span>
    );
  const release = (isDone: boolean) => {
    if (dragged.current === null) return;
    onMove(isDone ? dragged.current : time, true);
    dragged.current = null;
  };
  return (
    <span
      role="slider"
      tabIndex={0}
      aria-label={end === "a" ? "这一段的开头" : "这一段的结尾"}
      aria-valuemin={Math.round(limits[0])}
      aria-valuemax={Math.round(limits[1])}
      aria-valuenow={Math.round(time)}
      aria-valuetext={formatTime(time)}
      {...shape}
      className={styles.post}
      style={style}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        dragged.current = time;
      }}
      onPointerMove={(event) => {
        if (dragged.current === null) return;
        dragged.current = within(timeAt(event));
        onMove(dragged.current, false);
      }}
      onPointerUp={() => release(true)}
      onPointerCancel={() => release(true)}
      onKeyDown={(event) => {
        const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
        if (!step || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
        event.preventDefault();
        event.stopPropagation();
        onMove(within(time + step), true);
      }}
    >
      {label}
    </span>
  );
}

interface RowsProps {
  songId: string;
  groove: Groove;
  box: Box;
  piece?: Piece | null;
  picking?: GroovePicking;
  onAdjust?: (from: number, to: number) => void;
}

function Rows({ songId, groove, box, piece = null, picking, onAdjust }: RowsProps) {
  const { time, isMoving, seek } = useGrooveTime(songId, groove.duration);
  /** 手还没松开时的那一段；这时行不换大小，免得线从手指底下跑掉 */
  const [draft, setDraft] = useState<(Piece & { heldAt: number }) | null>(null);
  const grabbed = useRef<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const isNarrow = box.width < NARROW;
  const rows = layoutRows(groove.duration, draft?.heldAt ?? time, {
    height: box.height,
    minRow: isNarrow ? 44 : 58,
    maxRow: isNarrow ? 58 : 78,
  });
  const labels = isNarrow ? 40 : 48;
  const width = box.width - labels;
  const from = picking?.from ?? null;
  const shown = draft ?? (from !== null ? { a: from, b: from } : piece);

  const timeAt = (event: React.PointerEvent) => {
    const { left, top } = ref.current!.getBoundingClientRect();
    const at = timeInRows(rows, event.clientX - left - labels, event.clientY - top, width);
    return Math.round(at * 10) / 10;
  };
  const hold = (a: number, b: number) =>
    setDraft((old) => ({ a: Math.min(a, b), b: Math.max(a, b), heldAt: old?.heldAt ?? time }));
  const letGo = (event: React.PointerEvent) => {
    const start = grabbed.current;
    if (start === null || !picking) return;
    const at = timeAt(event);
    grabbed.current = null;
    setDraft(null);
    if (Math.abs(at - start) >= SHORTEST_LOOP) picking.finish(start, at);
    else if (from === null) picking.mark(at);
  };
  const movePost = (end: "a" | "b") => (at: number, isDone: boolean) => {
    if (!shown) return;
    const next = { ...shown, [end]: at };
    if (!isDone) return hold(next.a, next.b);
    setDraft(null);
    onAdjust?.(next.a, next.b);
  };
  const post = (end: "a" | "b") =>
    shown && (
      <Post
        end={end}
        time={shown[end]}
        rows={rows}
        width={width}
        timeAt={timeAt}
        limits={
          end === "a" ? [0, shown.b - SHORTEST_LOOP] : [shown.a + SHORTEST_LOOP, groove.duration]
        }
        onMove={picking ? undefined : movePost(end)}
      />
    );
  const cutOf = (row: GrooveRow) => {
    if (!shown || shown.a === shown.b) return undefined;
    const length = row.to - row.from;
    const cut = {
      from: Math.max(0, (shown.a - row.from) / length),
      to: Math.min(1, (shown.b - row.from) / length),
    };
    return cut.to > cut.from ? cut : null;
  };

  return (
    <div
      ref={ref}
      className={styles.rows}
      data-narrow={isNarrow || undefined}
      data-moving={isMoving || undefined}
      data-held={draft ? "" : undefined}
    >
      {rows.map((row) => (
        <Row
          key={row.from}
          groove={groove}
          row={row}
          width={width}
          played={Math.max(0, Math.min(1, (time - row.from) / (row.to - row.from)))}
          cut={cutOf(row)}
          onSeek={seek}
        />
      ))}
      {picking && (
        <div
          data-testid="loop-catcher"
          className={styles.catcher}
          onPointerDown={(event) => {
            if (event.button !== 0 || !event.isPrimary) return;
            event.currentTarget.setPointerCapture?.(event.pointerId);
            const at = timeAt(event);
            grabbed.current = from ?? at;
            hold(grabbed.current, at);
          }}
          onPointerMove={(event) => {
            if (grabbed.current !== null) hold(grabbed.current, timeAt(event));
          }}
          onPointerUp={letGo}
          onPointerCancel={() => {
            grabbed.current = null;
            setDraft(null);
          }}
        />
      )}
      {post("a")}
      {shown && shown.b > shown.a && post("b")}
    </div>
  );
}

const REASONS = {
  missing: "这首歌没有存在本机，画不出它的响度。",
  unreadable: "这个文件的声音读不出来，画不出它的响度。",
};

/** 没有歌词的歌：把唱片上那根线拉直，一行一行排开，点哪里就从哪里放。 */
export function SongGroove({
  song,
  footer,
  ...loop
}: {
  song: Song;
  /** 代替下面找歌词的那一行 */
  footer?: React.ReactNode;
} & Pick<RowsProps, "piece" | "picking" | "onAdjust">) {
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
        <div className={styles.ways}>{footer ?? ways}</div>
      </div>
    );
  }
  return (
    <div className={styles.groove}>
      <div ref={boxRef} className={styles.box}>
        {!groove && <Waiting className={styles.waiting}>正在听这首歌的响度</Waiting>}
        {groove && typeof groove !== "string" && box.width > 0 && (
          <Rows songId={song.id} groove={groove} box={box} {...loop} />
        )}
      </div>
      <div className={styles.ways}>
        {footer ?? (
          <>
            <p>这首歌还没有歌词</p>
            {ways}
          </>
        )}
      </div>
    </div>
  );
}
