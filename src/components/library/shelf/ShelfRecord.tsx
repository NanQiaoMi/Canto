"use client";

import React, { useEffect, useRef, useState } from "react";
import { formatArtist } from "@/lib/library/artistName";
import { songMenuProps } from "@/lib/songMenu/songMenu";
import { SleeveFront } from "./Sleeve";
import { spineLook, spineWidth, type ShelfRecordItem } from "./shelfSections";
import { useSpineInk } from "./useSpineInk";
import styles from "./RecordShelf.module.css";

interface ShelfRecordProps {
  item: ShelfRecordItem;
  /** 抽出去放在展台上了，架子上只留一道空和名字 */
  isOut: boolean;
  isLeaning: boolean;
  /** 架子有空，封面朝外摆 */
  isFace: boolean;
  /** 书脊露出整层那幅画的哪一段 */
  artAt: number;
  /** 在这一段里第几张，进场时按这个先后推进来 */
  place: number;
  isDimmed: boolean;
  onToggle: () => void;
  /** 指着、按住或用键盘选到：多半要点，先把它的唱片刻好 */
  onAim: () => void;
}

/** 架子上的一张：露着书脊，或者封面朝外。点一下抽到展台上，再点一下放回来 */
export function ShelfRecord({
  item,
  isOut,
  isLeaning,
  isFace,
  artAt,
  place,
  isDimmed,
  onToggle,
  onAim,
}: ShelfRecordProps) {
  const ref = useRef<HTMLDivElement>(null);
  const ink = useSpineInk(item);
  /** 第一次指到才放封面，没碰过的不读 */
  const [hasPeek, setHasPeek] = useState(false);
  /** 手指按着。浏览器不一定把触摸算成 :active，自己记 */
  const [isHeld, setIsHeld] = useState(false);
  const letGo = () => setIsHeld(false);
  const aim = () => {
    setHasPeek(true);
    onAim();
  };

  // 窄屏一行能左右划：抽出来的那张露在外面一半时，划到看得见
  useEffect(() => {
    if (!isOut) return;
    const record = ref.current;
    const row = record?.closest<HTMLElement>("[data-shelf]");
    if (!record || !row) return;
    const left = record.offsetLeft - row.offsetLeft;
    const right = left + record.offsetWidth;
    const edge = 20;
    if (left < row.scrollLeft + edge) row.scrollLeft = left - edge;
    else if (right > row.scrollLeft + row.clientWidth - edge) {
      row.scrollLeft = right - row.clientWidth + edge;
    }
  }, [isOut]);

  const width = spineWidth(item);
  const count = item.song ? formatArtist(item.song.artist) : `${item.count} 首`;
  return (
    <div
      ref={ref}
      data-record={item.id}
      data-state={isOut ? "open" : "in"}
      data-look={spineLook(item.title)}
      data-leaning={isLeaning || undefined}
      data-face={isFace || undefined}
      data-dimmed={isDimmed || undefined}
      className={styles.record}
      style={
        {
          "--at": place,
          "--t": isFace ? "var(--h)" : `${width}px`,
          "--art-at": `${-artAt}px`,
          "--letter": `${width > 48 ? 22 : width > 36 ? 18 : 16}px`,
          ...ink,
        } as React.CSSProperties
      }
      onPointerEnter={(event) => event.pointerType === "mouse" && aim()}
      onPointerDown={(event) => {
        if (event.pointerType === "mouse") return;
        aim();
        setIsHeld(true);
      }}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onPointerLeave={letGo}
      data-held={isHeld || undefined}
      onFocus={aim}
      {...(item.song && songMenuProps(item.song))}
    >
      <button
        type="button"
        data-spine
        className={styles.spine}
        aria-label={`${item.title}，${count}`}
        aria-expanded={isOut}
        title={isOut ? "放回来" : undefined}
        onClick={onToggle}
      >
        {isFace ? <SleeveFront covers={item.covers} title="" /> : <u />}
        <b>{item.title}</b>
        {!isFace && <i>{item.song ? "" : item.count}</i>}
      </button>
      {hasPeek && !isFace && !isOut && (
        <div data-peek className={styles.peek}>
          <SleeveFront covers={item.covers} title={item.title} />
        </div>
      )}
    </div>
  );
}
