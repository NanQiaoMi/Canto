"use client";

import React, { useEffect, useRef, useState } from "react";
import { Word } from "./SideSheet";
import styles from "./AskFirst.module.css";

interface AskFirstProps {
  /** 平时显示的词 */
  label: string;
  /** 点了以后先说清楚会怎样 */
  question: React.ReactNode;
  /** 确定要做的那个词，和 label 说同一件事 */
  yes: string;
  no?: string;
  disabled?: boolean;
  solid?: boolean;
  onYes: () => void;
}

/** 收不回来的事先问一句。问话就在原处展开，焦点落在「先不」上，按 Esc 收起 */
export function AskFirst({
  label,
  question,
  yes,
  no = "先不",
  disabled,
  solid,
  onYes,
}: AskFirstProps) {
  const [isAsking, setAsking] = useState(false);
  const noRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isAsking) return;
    noRef.current?.focus();
    // 捕获阶段截住：外面那张纸也在等 Esc，这一下只收问话
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setAsking(false);
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isAsking]);

  if (!isAsking) {
    return solid ? (
      <button
        type="button"
        disabled={disabled}
        className={styles.solid}
        onClick={() => setAsking(true)}
      >
        {label}
      </button>
    ) : (
      <Word disabled={disabled} onClick={() => setAsking(true)}>
        {label}
      </Word>
    );
  }
  return (
    <div
      data-library-layer=""
      data-takes-escape=""
      role="group"
      aria-label={label}
      className={styles.ask}
    >
      <p>{question}</p>
      <button
        type="button"
        className={styles.solid}
        onClick={() => {
          setAsking(false);
          onYes();
        }}
      >
        {yes}
      </button>
      <button ref={noRef} type="button" className={styles.no} onClick={() => setAsking(false)}>
        {no}
      </button>
    </div>
  );
}
