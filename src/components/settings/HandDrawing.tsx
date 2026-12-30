"use client";

import React, { useId } from "react";
import type { GestureCommandId } from "@/lib/gesture/types";
import styles from "./HandDrawing.module.css";

export type HandPose = "open_palm" | "fist" | "point";

/** 一截手指或手掌：一条粗线，两头圆 */
type Limb = readonly [path: string, width: number];

const WRIST: Limb = ["M60 104L60 128", 30];
const CURLED: readonly (readonly Limb[])[] = [
  [["M42 54L42 70", 13]],
  [["M55 50L55 71", 13]],
  [["M68 51L68 71", 13]],
  [["M80 55L80 69", 11]],
];
const FIST_PALM: readonly Limb[] = [["M46 64L76 64L72 94L50 94Z", 22], WRIST];
const FIST_THUMB: readonly Limb[] = [["M34 74L42 86L64 83", 13]];

/** 从后往前一层层叠：后画的压住先画的 */
const POSES: Record<HandPose, readonly (readonly Limb[])[]> = {
  open_palm: [
    [
      ["M45 66L38 24", 12],
      ["M57 62L56 14", 13],
      ["M69 64L74 21", 12],
      ["M80 70L91 36", 10],
      ["M48 92L30 80L19 62", 13],
      ["M50 72L74 74L71 96L53 96Z", 22],
      WRIST,
    ],
  ],
  fist: [FIST_PALM, ...CURLED, FIST_THUMB],
  point: [FIST_PALM, [["M42 66L39 16", 13]], ...CURLED.slice(1), FIST_THUMB],
};

/** 掌纹 */
const CREASES = [
  "M44 82C52 80 60 84 68 92",
  "M46 74C56 72 66 74 80 80",
  "M50 104C50 94 54 88 60 86",
];

function Limbs({ limbs, hatch }: { limbs: readonly Limb[]; hatch: string }) {
  const pass = (stroke: string, grow: number, transform?: string) => (
    <g stroke={stroke} fill={stroke} transform={transform}>
      {limbs.map(([d, width]) => (
        <path key={d} d={d} strokeWidth={width + grow} />
      ))}
    </g>
  );
  // 墨边、纸面、排线，再用纸面盖住受光的一侧，只在右下留一道阴影
  return (
    <>
      {pass("currentColor", 3)}
      {pass("var(--hand-paper)", 0)}
      {pass(`url(#${hatch})`, 0)}
      {pass("var(--hand-paper)", -5, "translate(-2.4 -1.2)")}
    </>
  );
}

/** 刻线的手：粗轮廓，右下角用平行线打阴影，手腕齐着裁断 */
export function Hand({ pose }: { pose: HandPose }) {
  const hatch = useId().replace(/:/g, "");
  return (
    <>
      <defs>
        <pattern
          id={hatch}
          width="2.6"
          height="2.6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(38)"
        >
          <rect width="2.6" height="2.6" fill="var(--hand-paper)" />
          <rect width="2.6" height="1.1" fill="currentColor" />
        </pattern>
        <clipPath id={`${hatch}c`}>
          <rect x="-20" y="-10" width="160" height="130" />
        </clipPath>
      </defs>
      <g strokeLinecap="round" strokeLinejoin="round" clipPath={`url(#${hatch}c)`}>
        {POSES[pose].map((limbs, index) => (
          <Limbs key={index} limbs={limbs} hatch={hatch} />
        ))}
        {pose === "open_palm" && (
          <g fill="none" stroke="currentColor" strokeWidth="1.3">
            {CREASES.map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
        )}
      </g>
    </>
  );
}

const TRAILS = ["M102 50L130 50", "M106 66L126 66", "M102 82L130 82"];
const TURNS: Record<Exclude<GestureCommandId, "fist_hold">, number> = {
  swipe_left: 0,
  swipe_up: 90,
  swipe_right: 180,
  swipe_down: 270,
};
const RING = 2 * Math.PI * 58;

interface GestureFigureProps {
  command: GestureCommandId;
  /** 握拳还要停多久，0 到 1；没有就画满 */
  progress?: number;
}

/** 一个手势一幅小图：挥手拖着三道线，握拳外面一圈表示停住 */
export function GestureFigure({ command, progress }: GestureFigureProps) {
  if (command === "fist_hold") {
    return (
      <svg viewBox="-10 0 140 140" aria-hidden="true" className={styles.figure}>
        <g transform="translate(9 18) scale(0.85)">
          <Hand pose="fist" />
        </g>
        <circle cx="60" cy="72" r="58" className={styles.ringBase} />
        <circle
          cx="60"
          cy="72"
          r="58"
          transform="rotate(-90 60 72)"
          className={styles.ring}
          strokeDasharray={RING}
          strokeDashoffset={RING * (1 - (progress ?? 1))}
          data-live={progress !== undefined || undefined}
        />
      </svg>
    );
  }
  const turn = TURNS[command];
  return (
    <svg viewBox="-10 0 140 140" aria-hidden="true" className={styles.figure} data-way={command}>
      <g transform={`rotate(${turn} 60 70)`} className={styles.trails}>
        {TRAILS.map((d) => (
          <path key={d} d={d} pathLength={1} />
        ))}
      </g>
      <g className={styles.hand}>
        <g transform="translate(12 16) scale(0.8)">
          <Hand pose="open_palm" />
        </g>
      </g>
    </svg>
  );
}
