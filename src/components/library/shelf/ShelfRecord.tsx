"use client";

import React, { useEffect, useRef, useState } from "react";
import { songMenuProps } from "@/lib/songMenu/songMenu";
import { RecordProgress, Sleeve, type RecordPlayback } from "./Sleeve";
import { spineLook, spineWidth, type ShelfRecordItem } from "./shelfSections";
import { useSpineInk } from "./useSpineInk";
import styles from "./RecordShelf.module.css";

interface ShelfRecordProps {
  item: ShelfRecordItem;
  /** 抽出来：在原地展开（宽屏），或只是冒个头、内容放在架子下面（窄屏） */
  state: "in" | "open" | "raised";
  isLeaning: boolean;
  /** 书脊露出整层那幅画的哪一段 */
  artAt: number;
  isDimmed: boolean;
  /** 抽出来的那张才有 */
  playback: RecordPlayback | null;
  onToggle: () => void;
  children?: React.ReactNode;
}

const PULL_MS = 480;

/** 一张唱片：平时只露书脊，抽出来转成封面，黑胶滑出半张，旁边是曲目 */
export function ShelfRecord({
  item,
  state,
  isLeaning,
  artAt,
  isDimmed,
  playback,
  onToggle,
  children,
}: ShelfRecordProps) {
  const ref = useRef<HTMLDivElement>(null);
  const ink = useSpineInk(item);
  const isOpen = state === "open";
  // 放回去时内容多留一会儿，等封面转回书脊
  const [isKept, setIsKept] = useState(isOpen);
  if (isOpen && !isKept) setIsKept(true);
  useEffect(() => {
    if (isOpen || !isKept) return;
    const timer = setTimeout(() => setIsKept(false), PULL_MS);
    return () => clearTimeout(timer);
  }, [isOpen, isKept]);

  // 抽出来以后整张都要看得见
  useEffect(() => {
    if (state === "in") return;
    const timer = setTimeout(
      () => {
        const record = ref.current;
        const row = record?.closest<HTMLElement>("[data-shelf]");
        if (!record || !row) return;
        const box = record.getBoundingClientRect();
        const view = row.getBoundingClientRect();
        const edge = 44;
        if (box.left < view.left + edge) row.scrollLeft += box.left - view.left - edge;
        else if (box.right > view.right - edge) {
          row.scrollLeft += Math.min(box.right - view.right + edge, box.left - view.left - edge);
        }
        row.scrollIntoView?.({ block: "nearest" });
      },
      state === "open" ? PULL_MS : 0
    );
    return () => clearTimeout(timer);
  }, [state]);

  const width = spineWidth(item);
  const count = item.song ? item.song.artist : `${item.count} 首`;
  return (
    <div
      ref={ref}
      data-record={item.id}
      data-state={state}
      data-look={spineLook(item.title)}
      data-leaning={isLeaning || undefined}
      data-dimmed={isDimmed || undefined}
      className={styles.record}
      style={
        {
          "--t": `${width}px`,
          "--art-at": `${-artAt}px`,
          "--letter": `${width > 48 ? 24 : width > 36 ? 19 : 16}px`,
          ...ink,
        } as React.CSSProperties
      }
      {...(item.song && songMenuProps(item.song))}
    >
      <button
        type="button"
        data-spine
        className={styles.spine}
        aria-label={`${item.title}，${count}`}
        aria-expanded={state !== "in"}
        tabIndex={isOpen ? -1 : undefined}
        onClick={onToggle}
      >
        <u />
        <b>{item.title}</b>
        <i>{item.song ? "" : item.count}</i>
      </button>
      {isKept && (
        <>
          <Sleeve item={item} playback={playback} />
          <section className={styles.info} aria-label={item.title} inert={!isOpen}>
            {children}
          </section>
          {isOpen && <RecordProgress {...playback} />}
        </>
      )}
    </div>
  );
}
