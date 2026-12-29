import React from "react";
import styles from "./Waiting.module.css";

/** 等待时的圆：一根线画满一圈，再从头擦掉 */
export function DrawnRing({ size = 18 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      data-drawn-ring
      aria-hidden="true"
      className={styles.ring}
    >
      <circle cx="12" cy="12" r="10" pathLength="100" />
    </svg>
  );
}

interface WaitingProps {
  /** 在等什么，一句话 */
  children: React.ReactNode;
  className?: string;
}

/** 等待提示：0.3 秒内做完就不出现（.late 在 app/touch.css） */
export function Waiting({ children, className = "" }: WaitingProps) {
  return (
    <p role="status" className={`late ${styles.waiting} ${className}`}>
      <DrawnRing />
      <span>{children}</span>
    </p>
  );
}
