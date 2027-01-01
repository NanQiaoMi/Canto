"use client";

import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useGrooveTime } from "@/components/paper/grooveTime";
import { Waiting } from "@/components/paper/Waiting";
import type { Groove } from "@/lib/disc/groove";
import {
  angleAt,
  layoutRings,
  ringPath,
  timeAtPoint,
  type Ring,
  type RingSpace,
} from "@/lib/disc/rings";
import { formatTime } from "@/utils/formatTime";
import styles from "./GrooveRings.module.css";

const turn = (angle: number) => ({ transform: `rotate(${angle.toFixed(5)}rad)` });

/** 以放到的角度为界切开屏幕，只露出放过的（或没放的）那一边 */
function sideOf({ width, height, cx, cy }: RingSpace, angle: number, isPrinted: boolean) {
  const far = width + height;
  const along = [-Math.cos(angle) * far, Math.sin(angle) * far];
  // 角度往下为正，放过的在上面
  const away = [along[1] * (isPrinted ? -1 : 1), along[0] * (isPrinted ? 1 : -1)];
  const corners = [
    [along[0], along[1]],
    [-along[0], -along[1]],
    [away[0] - along[0], away[1] - along[1]],
    [away[0] + along[0], away[1] + along[1]],
  ];
  const points = corners.map(([x, y]) => `${(cx + x).toFixed(2)}px ${(cy + y).toFixed(2)}px`);
  return { clipPath: `polygon(${points.join(",")})` };
}

interface OneRingProps {
  groove: Groove;
  ring: Ring;
  space: RingSpace;
  angle: number;
  onSeek: (time: number) => void;
}

const OneRing = React.memo(function OneRing({ groove, ring, space, angle, onSeek }: OneRingProps) {
  const d = useMemo(() => ringPath(groove, ring, space), [groove, ring, space]);
  return (
    // 手指和鼠标由外层算点在哪一圈；这个按钮留给读屏软件，从这一圈开头放
    <button
      type="button"
      tabIndex={-1}
      title=""
      aria-label={`从 ${formatTime(ring.from)} 开始放`}
      data-now={ring.isNow || undefined}
      className={styles.ring}
      onClick={(event) => {
        event.stopPropagation();
        onSeek(ring.from);
      }}
    >
      {[false, true].map(
        (isPrinted) =>
          (isPrinted ? angle > ring.start : angle < ring.end) && (
            <svg
              key={String(isPrinted)}
              width={space.width}
              height={space.height}
              data-printed={isPrinted || undefined}
              style={ring.isNow ? sideOf(space, angle, isPrinted) : undefined}
            >
              <path d={d} />
            </svg>
          )
      )}
    </button>
  );
});

/** 横跨一圈的短线 */
const needleStyle = ({ cx, cy }: RingSpace, ring: Ring, angle: number): React.CSSProperties => ({
  left: cx - ring.radius - ring.band / 2,
  top: cy - 1,
  width: ring.band,
  transformOrigin: `${ring.radius + ring.band / 2}px 1px`,
  ...turn(-angle),
});

const pointOn = ({ cx, cy }: RingSpace, ring: Ring, angle: number) => ({
  left: cx - Math.cos(angle) * ring.radius,
  top: cy + Math.sin(angle) * ring.radius,
});

interface RingsProps {
  songId: string;
  groove: Groove;
  space: RingSpace;
  ignoresTap: () => boolean;
}

function Rings({ songId, groove, space, ignoresTap }: RingsProps) {
  const { time, isMoving, seek } = useGrooveTime(songId, groove.duration);
  const [peek, setPeek] = useState<number | null>(null);
  const ringAt = (rings: Ring[], at: number) => rings.find((ring) => at < ring.to) ?? rings.at(-1);
  // 只在换圈时重排；圈里的时间怎么走都不重画线
  const startsAt = ringAt(layoutRings(groove.duration, 0, space), time)?.from ?? 0;
  const rings = useMemo(
    () => layoutRings(groove.duration, startsAt, space),
    [groove.duration, startsAt, space]
  );
  const seekRef = useRef(seek);
  useLayoutEffect(() => {
    seekRef.current = seek;
  });
  const [onSeek] = useState(() => (to: number) => seekRef.current(to));

  const timeOf = (event: React.MouseEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    return timeAtPoint(rings, space, event.clientX - box.left, event.clientY - box.top);
  };
  const current = ringAt(rings, time);
  const aimed = peek === null ? undefined : ringAt(rings, peek);
  return (
    <div
      data-testid="groove-rings"
      className={styles.rings}
      data-moving={isMoving || undefined}
      data-aimed={aimed !== undefined || undefined}
      onPointerMove={(event) => {
        if (event.pointerType === "mouse") setPeek(timeOf(event));
      }}
      onPointerLeave={() => setPeek(null)}
      onClick={(event) => {
        const to = ignoresTap() ? null : timeOf(event);
        if (to === null) return;
        event.stopPropagation();
        seek(to);
      }}
    >
      {rings.map((ring) => (
        <OneRing key={ring.from} {...{ groove, ring, space, onSeek }} angle={angleAt(ring, time)} />
      ))}
      {current && (
        <span
          key={current.from}
          className={`${styles.needle} ${styles.head}`}
          style={needleStyle(space, current, angleAt(current, time))}
        />
      )}
      {peek !== null && aimed && (
        <span data-testid="groove-peek" className={styles.peek}>
          <span className={styles.needle} style={needleStyle(space, aimed, angleAt(aimed, peek))} />
          <b style={pointOn(space, aimed, angleAt(aimed, peek))}>{formatTime(peek)}</b>
        </span>
      )}
    </div>
  );
}

interface GrooveRingsProps {
  songId: string;
  /** 还在听是 null */
  groove: Groove | null;
  /** 触屏上控件隐藏时，第一下只叫出控件 */
  ignoresTap: () => boolean;
}

/** 没有歌词的歌：唱片的纹路往外长满左边，从最外圈往里放，点哪里就从哪里放。 */
export function GrooveRings({ songId, groove, ignoresTap }: GrooveRingsProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const hubRef = useRef<HTMLSpanElement>(null);
  const [space, setSpace] = useState<RingSpace | null>(null);

  // 圆心和里圈多大写在样式里（.hub），和右边的唱片同一套尺寸；这里只量
  useLayoutEffect(() => {
    const box = boxRef.current;
    const hub = hubRef.current;
    if (!box || !hub) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = box;
      const { offsetLeft, offsetTop: cy, offsetWidth: inner } = hub;
      const next = { width, height, cx: offsetLeft + inner, cy, inner };
      setSpace((old) =>
        old && (Object.keys(next) as (keyof RingSpace)[]).every((key) => old[key] === next[key])
          ? old
          : next
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(hub);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={boxRef} className={styles.box}>
      <span ref={hubRef} className={styles.hub} />
      {!groove && <Waiting className={styles.waiting}>正在听这首歌的响度</Waiting>}
      {groove && space && <Rings {...{ songId, groove, space, ignoresTap }} />}
    </div>
  );
}
