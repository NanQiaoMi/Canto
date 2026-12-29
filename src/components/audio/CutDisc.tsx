import React from "react";
import { CUT_LABEL_RADIUS, cutRings } from "@/lib/disc/cutRings";
import type { CutTrack } from "@/store/trackCuttingStore";
import styles from "./AudioTools.module.css";

const GROOVE_GAP = 1.45;

interface CutDiscProps {
  tracks: readonly CutTrack[];
  /** 整轨有多长；不知道就是 null */
  total: number | null;
  /** 指着的，或者正在试听的那首 */
  pointed: number | null;
  onPoint: (trackNumber: number | null) => void;
  onListen: (trackNumber: number) => void;
}

/** 整轨画成一张唱片：一首一圈，从外往里排，宽的就是长的。下面的列表能做同样的事，图对读屏隐藏 */
export function CutDisc({ tracks, total, pointed, onPoint, onListen }: CutDiscProps) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={styles.rings} data-cut-disc>
      {cutRings(tracks, total).map(({ trackNumber, radius, width }, index) => (
        <g
          key={trackNumber}
          data-ring={trackNumber}
          data-pointed={pointed === trackNumber ? "" : undefined}
          data-left-out={tracks[index].selected ? undefined : ""}
          onPointerEnter={() => onPoint(trackNumber)}
          onPointerLeave={() => onPoint(null)}
          onClick={() => onListen(trackNumber)}
        >
          <circle cx="50" cy="50" r={radius} strokeWidth={width} className={styles.hit} />
          <circle cx="50" cy="50" r={radius} strokeWidth={width} className={styles.piece} />
          {Array.from({ length: Math.floor(width / GROOVE_GAP) }, (_, line) => (
            <circle
              key={line}
              cx="50"
              cy="50"
              r={radius + width / 2 - (line + 0.5) * GROOVE_GAP}
              className={styles.groove}
            />
          ))}
          <circle cx="50" cy="50" r={radius + width / 2} className={styles.gap} />
        </g>
      ))}
      {tracks.length === 0 && (
        <>
          <circle cx="50" cy="50" r="49" className={styles.gap} />
          {Array.from({ length: 22 }, (_, line) => (
            <circle
              key={line}
              cx="50"
              cy="50"
              r={47.5 - line * GROOVE_GAP}
              className={styles.groove}
            />
          ))}
        </>
      )}
      <circle cx="50" cy="50" r={CUT_LABEL_RADIUS} className={styles.gap} />
      <circle cx="50" cy="50" r="2" className={styles.gap} />
    </svg>
  );
}
