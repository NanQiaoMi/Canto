import React from "react";
import { spiral } from "@/components/paper/EmptyArt";
import styles from "./DeadEnd.module.css";

const GROOVE = spiral(200, 200, 194, 68, 21, 120);
/** 裂口从上到下的折线；两半共用，错开以后对得上 */
const CRACK = "L200 -40L199 24L182 74L226 132L188 196L222 262L190 330L208 440";

/** 一张断成两半的唱片，右边那半滑开了一点 */
function BrokenDisc() {
  return (
    <svg viewBox="-6 -6 440 420" className={styles.disc} aria-hidden="true">
      <defs>
        <clipPath id="dead-end-left">
          <path d={`M-40 -40${CRACK}L-40 440Z`} />
        </clipPath>
        <clipPath id="dead-end-right">
          <path d={`M440 -40${CRACK}L440 440Z`} />
        </clipPath>
      </defs>
      {["left", "right"].map((side) => (
        <g key={side} className={side === "right" ? styles.slid : undefined}>
          <g clipPath={`url(#dead-end-${side})`}>
            <circle cx="200" cy="200" r="60" className={styles.label} />
            <path d={GROOVE} />
            <circle cx="200" cy="200" r="5" className={styles.hole} />
          </g>
        </g>
      ))}
    </svg>
  );
}

interface DeadEndProps {
  title: string;
  hint: string;
  children: React.ReactNode;
}

/** 走不下去的整页：网址不对，或者整个界面出错 */
export function DeadEnd({ title, hint, children }: DeadEndProps) {
  return (
    <main className={styles.page}>
      <BrokenDisc />
      <div className={styles.words}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.hint}>{hint}</p>
        <div className={styles.acts}>{children}</div>
      </div>
    </main>
  );
}
