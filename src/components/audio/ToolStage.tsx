import React from "react";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import styles from "./AudioTools.module.css";

interface EngravedDiscProps {
  /** 刻到百分之几：从最外圈往里一圈圈刻满 */
  percent: number;
  small?: boolean;
  /** 正在进行时说明在做什么；不给就只是图 */
  label?: string;
}

export function EngravedDisc({ percent, small, label }: EngravedDiscProps) {
  const count = small ? 4 : 9;
  const step = 28 / (count - 1);
  const value = Math.round(Math.max(0, Math.min(100, percent)));
  return (
    <svg
      viewBox="0 0 100 100"
      className={`${styles.disc} ${small ? styles.small : ""}`}
      data-engraved={value}
      {...(label
        ? {
            role: "progressbar",
            "aria-label": label,
            "aria-valuenow": value,
            "aria-valuemin": 0,
            "aria-valuemax": 100,
          }
        : { "aria-hidden": true })}
    >
      <circle cx="50" cy="50" r="48" className={styles.rim} />
      {Array.from({ length: count }, (_, i) => {
        const r = 43 - i * step;
        const filled = Math.max(0, Math.min(1, (value / 100) * count - i));
        return (
          <React.Fragment key={i}>
            <circle cx="50" cy="50" r={r} className={styles.plain} />
            {filled > 0 && (
              <circle
                cx="50"
                cy="50"
                r={r}
                pathLength={1}
                strokeDasharray={`${filled} 1`}
                transform="rotate(-90 50 50)"
                className={styles.cut}
              />
            )}
          </React.Fragment>
        );
      })}
      <circle cx="50" cy="50" r="2.4" className={styles.rim} />
    </svg>
  );
}

interface ToolStageProps {
  /** 左边那一叠：前几首的封面，没有封面就是空的一张 */
  covers: readonly (string | undefined)[];
  headline: string;
  line?: React.ReactNode;
  percent: number;
  children?: React.ReactNode;
}

/** 左边是原来的，右边是转出来的，中间说怎么变 */
export function ToolStage({ covers, headline, line, percent, children }: ToolStageProps) {
  const shown = covers.length > 0 ? covers.slice(0, 3) : [undefined];
  return (
    <div className={styles.stage} data-tool-stage>
      <div className={styles.change}>
        <div className={styles.pile} data-count={shown.length} aria-hidden="true">
          {[...shown].reverse().map((cover, index) => (
            <span key={index}>
              {cover?.trim() && (
                <CoverImage src={cover} alt="" size="sm" sizes="96px" className="object-cover" />
              )}
            </span>
          ))}
        </div>
        <div className={styles.words}>
          <p className={styles.headline}>{headline}</p>
          {line && <p className={styles.line}>{line}</p>}
        </div>
        <EngravedDisc percent={percent} />
      </div>
      {children}
    </div>
  );
}
