import React from "react";
import { clockText, dayFraction, type Stretch } from "@/lib/history/dayTimeline";
import styles from "./History.module.css";

const HOURS = [0, 6, 12, 18, 24];

interface DayStripProps {
  stretches: Stretch[];
  /** 这首歌全长多少秒，用来看听完了没有 */
  lengthOf: (songId: string) => number;
  pointed: number | null;
  onPoint: (index: number | null) => void;
  onPick: (index: number) => void;
}

/** 一整天的刻线：一根是一首，听得越完整越高。没放歌的时候是空的 */
export function DayStrip({ stretches, lengthOf, pointed, onPoint, onPick }: DayStripProps) {
  return (
    <div className={styles.strip}>
      <div className={styles.lines}>
        {stretches.map((stretch, index) => {
          const from = dayFraction(stretch.start);
          const span = Math.min(1 - from, (stretch.end - stretch.start) / 86_400_000);
          return (
            <button
              key={stretch.start}
              type="button"
              data-pointed={pointed === index || undefined}
              aria-label={`看 ${clockText(stretch.start)} 开始的这一段，${stretch.plays.length} 首`}
              style={{ left: `${from * 100}%`, width: `max(3px, ${span * 100}%)` }}
              onPointerEnter={() => onPoint(index)}
              onPointerLeave={() => onPoint(null)}
              onClick={() => onPick(index)}
            >
              {stretch.plays.map((play) => {
                const heard = play.seconds
                  ? Math.min(1, play.seconds / (lengthOf(play.songId) || 240))
                  : 0;
                const wide = stretch.end - stretch.start;
                return (
                  <i
                    key={play.at}
                    style={{
                      left: `${wide ? ((play.at - stretch.start) / wide) * 100 : 0}%`,
                      height: `${22 + heard * 78}%`,
                    }}
                  />
                );
              })}
            </button>
          );
        })}
      </div>
      <div className={styles.hours} aria-hidden="true">
        {HOURS.map((hour) => (
          <span key={hour}>{hour} 点</span>
        ))}
      </div>
    </div>
  );
}
