import React from "react";
import { STORAGE_LABEL_RADIUS, storageRings } from "@/lib/disc/storageRings";
import styles from "./Storage.module.css";

/** 刻线的疏密：不靠颜色也分得开 */
const GROOVE: Record<string, number> = { music: 0.9, offline: 1.5, cache: 2.3 };

interface StorageDiscProps {
  parts: readonly { id: string; bytes: number }[];
  /** 片心里的大字和单位 */
  amount: string;
  unit: string;
  pointed: string | null;
  onPoint: (id: string | null) => void;
}

/** 占用空间的唱片。数字都写在旁边，图对读屏隐藏 */
export function StorageDisc({ parts, amount, unit, pointed, onPoint }: StorageDiscProps) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={styles.disc} data-storage-disc>
      {storageRings(parts).map(({ id, radius, width }) => {
        const gap = GROOVE[id];
        const inner = radius - width / 2;
        const count = gap ? Math.floor((width - 0.4) / gap) : 0;
        return (
          <g
            key={id}
            data-part={id}
            data-away={pointed !== null && pointed !== id ? "" : undefined}
            onPointerEnter={() => onPoint(id)}
            onPointerLeave={() => onPoint(null)}
          >
            <circle cx="50" cy="50" r={radius} strokeWidth={width} className={styles.ring} />
            {Array.from({ length: count }, (_, i) => (
              <circle
                key={i}
                cx="50"
                cy="50"
                r={inner + (i + 0.7) * gap}
                className={styles.groove}
              />
            ))}
            <circle cx="50" cy="50" r={inner + width} className={styles.edge} />
          </g>
        );
      })}
      <circle cx="50" cy="50" r={STORAGE_LABEL_RADIUS} className={styles.label} />
      <text x="50" y="51" className={styles.amount}>
        {amount}
      </text>
      <text x="50" y="59" className={styles.unit}>
        {unit}
      </text>
    </svg>
  );
}
