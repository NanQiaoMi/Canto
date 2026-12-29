"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { EngravedDisc } from "@/components/paper/EngravedDisc";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { songMenuProps } from "@/lib/songMenu/songMenu";
import { inkPalette, type InkPalette } from "@/lib/theme/coverInk";
import { extractCoverInk } from "@/utils/colorExtractor";
import { hueOf, spineLook, spineWidth, type ShelfRecordItem } from "./shelfSections";
import styles from "./RecordShelf.module.css";

/** 书脊的颜色取自第一张封面；没有封面或读不到就按名字算 */
function useSpineInk({ covers: [cover], title }: ShelfRecordItem): InkPalette {
  const named = useMemo(() => ({ vivid: 1, hue: hueOf(title) }), [title]);
  const [read, setRead] = useState<{ cover: string; palette: InkPalette } | null>(null);
  useEffect(() => {
    if (!cover) return;
    let isAlive = true;
    // 飞快滑过去的不取
    const timer = setTimeout(() => {
      void extractCoverInk(cover).then((ink) => {
        if (isAlive) setRead({ cover, palette: inkPalette(ink ?? named) });
      });
    }, 120);
    return () => {
      isAlive = false;
      clearTimeout(timer);
    };
  }, [cover, named]);
  return read && read.cover === cover ? read.palette : inkPalette(named);
}

/** 封套和滑出来的半张唱片 */
export function Sleeve({ item, isSpinning }: { item: ShelfRecordItem; isSpinning: boolean }) {
  const { covers, songs, title } = item;
  const first = songs[0];
  return (
    <div className={styles.art} aria-hidden="true">
      <div className={styles.vinyl}>
        <EngravedDisc
          className={isSpinning ? `${styles.disc} ${styles.spinning}` : styles.disc}
          song={{ id: `shelf-${item.id}`, cover: covers[0], title, artist: first?.artist }}
        />
      </div>
      <div className={styles.sleeve} data-grid={covers.length > 1 || undefined}>
        {covers.length > 0 ? (
          covers.map((cover) => (
            <span key={cover}>
              <CoverImage src={cover} alt="" sizes="400px" className="object-cover" />
            </span>
          ))
        ) : (
          <b>{title}</b>
        )}
      </div>
    </div>
  );
}

interface ShelfRecordProps {
  item: ShelfRecordItem;
  /** 抽出来：在原地展开（宽屏），或只是冒个头、内容放在架子下面（窄屏） */
  state: "in" | "open" | "raised";
  isLeaning: boolean;
  isDimmed: boolean;
  isSpinning: boolean;
  onToggle: () => void;
  children?: React.ReactNode;
}

const PULL_MS = 480;

/** 一张唱片：平时只露书脊，抽出来转成封面，黑胶滑出半张，旁边是曲目 */
export function ShelfRecord({
  item,
  state,
  isLeaning,
  isDimmed,
  isSpinning,
  onToggle,
  children,
}: ShelfRecordProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { field, spotDay, spotNight } = useSpineInk(item);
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
          "--letter": `${width > 48 ? 24 : width > 36 ? 19 : 16}px`,
          "--cover-field": field.join(" "),
          "--cover-day": spotDay.join(" "),
          "--cover-night": spotNight.join(" "),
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
        <b>{item.title}</b>
        <i>{item.song ? "" : item.count}</i>
      </button>
      {isKept && (
        <>
          <Sleeve item={item} isSpinning={isSpinning} />
          <section className={styles.info} aria-label={item.title} inert={!isOpen}>
            {children}
          </section>
        </>
      )}
    </div>
  );
}
