"use client";

import React, { useMemo, useState } from "react";
import { capsOf, KEY_ROWS, usesByKey } from "@/lib/shortcuts/keyboardLayout";
import styles from "./KeyboardMap.module.css";

interface KeyboardMapProps {
  bindings: Record<string, string[]>;
  /** 正指着或正在改的那条，它的键亮起来 */
  lit: string[];
  labelOf: (id: string) => string;
  showKeys: (spec: string) => string;
  /** 点了一个键：带到下面那一行 */
  onPick: (bindingId: string) => void;
}

/** 一张键盘：印了颜色的键有用处，指着看是做什么，点一下到下面那行去改 */
export function KeyboardMap({ bindings, lit, labelOf, showKeys, onPick }: KeyboardMapProps) {
  const uses = useMemo(() => usesByKey(bindings), [bindings]);
  const [pointed, setPointed] = useState<string | null>(null);
  const [lastPicked, setLastPicked] = useState<{ key: string; index: number } | null>(null);
  const litKeys = new Set(lit.flatMap(capsOf));
  const shown = pointed ? (uses.get(pointed) ?? []) : [];

  const pick = (key: string) => {
    const list = uses.get(key)!;
    // 一个键上有几条时，再点一次换下一条
    const index = lastPicked?.key === key ? (lastPicked.index + 1) % list.length : 0;
    setLastPicked({ key, index });
    onPick(list[index].id);
  };

  return (
    <div className={styles.map} onPointerLeave={() => setPointed(null)}>
      <div role="group" aria-label="键盘" className={styles.board}>
        {KEY_ROWS.map((row, rowIndex) => (
          <div key={rowIndex} className={styles.row}>
            {row.map(({ id, label, width }, index) => {
              const list = uses.get(id);
              const shared = {
                style: { flexGrow: width },
                "data-lit": litKeys.has(id) || undefined,
                onPointerEnter: () => setPointed(id),
              };
              if (!list) {
                return (
                  <span key={index} aria-hidden="true" className={styles.key} {...shared}>
                    {label}
                  </span>
                );
              }
              const isAlone = capsOf(list[0].spec).length === 1;
              return (
                <button
                  key={index}
                  type="button"
                  // 键盘操作走下面的列表，这里不多占几十次 Tab
                  tabIndex={-1}
                  data-use={isAlone ? "alone" : "combo"}
                  aria-label={`${label}：${list.map((use) => labelOf(use.id)).join("、")}`}
                  onClick={() => pick(id)}
                  className={styles.key}
                  {...shared}
                >
                  {label}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <p className={styles.note}>
        {shown.length > 0
          ? shown.map(({ id, spec }) => (
              <span key={id + spec}>
                <b>{showKeys(spec)}</b> {labelOf(id)}
              </span>
            ))
          : "实心的键单独按就有用，空心的要和 Ctrl、Shift 一起按。指着看是做什么，点一下去改。"}
      </p>
    </div>
  );
}
