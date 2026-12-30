"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { engraveSpineArt, type SpineArt } from "@/services/spineArt";
import { isLeaning, spineOffsets, type ShelfPiece, type ShelfRecordItem } from "./shelfSections";
import styles from "./RecordShelf.module.css";

/** 画从书脊的这个高度开始，上面留给名字；和 module.css 里 .spine u 一致 */
const ART_TOP = 0.3;
/** 停下来再刻：一路滚过去、拖窗口时不刻 */
const SETTLE_MS = 160;

function useIsNear(ref: React.RefObject<HTMLElement | null>): boolean {
  const [isNear, setIsNear] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => setIsNear(entries.at(-1)!.isIntersecting),
      { rootMargin: "500px" }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);
  return isNear;
}

/** 这些书脊合起来的一幅画：优先用 firstCover，读不出来再用架子上的封面 */
function useArt(pieces: ShelfPiece[], height: number, isWanted: boolean, firstCover?: string) {
  const { at, width } = useMemo(() => spineOffsets(pieces), [pieces]);
  const [art, setArt] = useState<SpineArt | null>(null);
  const own = pieces.flatMap(({ items }) => items.slice(0, 4).flatMap(({ covers }) => covers[0]));
  const covers = [firstCover, ...own].filter(Boolean).slice(0, 3).join("\n");
  useEffect(() => {
    if (!isWanted || !covers || width === 0) return;
    let isAlive = true;
    const size = { width, height: Math.round(height * (1 - ART_TOP)) };
    const timer = setTimeout(() => {
      void engraveSpineArt(covers.split("\n"), size).then((next) => {
        if (isAlive) setArt(next);
      });
    }, SETTLE_MS);
    return () => {
      isAlive = false;
      clearTimeout(timer);
    };
  }, [covers, width, height, isWanted]);
  const style =
    art && covers
      ? ({
          "--art-dark": `url("${art.dark}")`,
          "--art-light": `url("${art.light}")`,
          "--art-width": `${width}px`,
        } as React.CSSProperties)
      : undefined;
  return { at, style };
}

export type RenderRecord = (
  item: ShelfRecordItem,
  isLeaning: boolean,
  /** 露出画的哪一段（从左边数的像素） */
  artAt: number,
  /** 在这一段里从左边数第几张 */
  place: number,
  /** 封面朝外 */
  isFace: boolean
) => React.ReactNode;

interface PieceProps {
  piece: ShelfPiece;
  /** 抽出来的那张在这一段，不能收掉 */
  isPinned: boolean;
  render: RenderRecord;
  /** 整层的画由外面给；窄屏每段自己一幅 */
  offsets?: Map<string, number>;
  height: number;
  firstCover?: string;
}

/** 架子的一段。离得远的只占位置不画，几千张也不卡 */
function Piece({ piece, isPinned, render, offsets, height, firstCover }: PieceProps) {
  const ref = useRef<HTMLDivElement>(null);
  const isShown = useIsNear(ref) || isPinned;
  const own = useMemo(() => [piece], [piece]);
  const art = useArt(own, height, isShown && !offsets, firstCover);
  const at = offsets ?? art.at;
  const { items, name, start, total, width } = piece;
  return (
    <div
      ref={ref}
      className={styles.piece}
      data-art={art.style ? "" : undefined}
      style={{ ...art.style, ...(isShown ? undefined : { width }) }}
    >
      <div className={styles.records}>
        {isShown &&
          items.map((item, index) =>
            render(
              item,
              isLeaning(piece, index),
              at.get(item.id) ?? 0,
              index,
              Boolean(piece.faces?.has(item.id))
            )
          )}
      </div>
      <div className={styles.board} />
      <p className={styles.tag}>
        {start === 0 && <b>{name}</b>}
        {start === 0 ? `${total} 张` : `第 ${start + 1} 到 ${start + items.length} 张`}
      </p>
    </div>
  );
}

interface ShelfRowProps {
  pieces: ShelfPiece[];
  isNarrow: boolean;
  /** 书脊正从右边推进来 */
  isArriving: boolean;
  openId?: string;
  /** 书脊的高度 */
  height: number;
  /** 正在放的封面，只给第一层 */
  firstCover?: string;
  render: RenderRecord;
}

/** 一层架子：书脊合起来是一幅画，抽走一张，画就缺一条 */
export function ShelfRow({
  pieces,
  isNarrow,
  isArriving,
  openId,
  height,
  firstCover,
  render,
}: ShelfRowProps) {
  const ref = useRef<HTMLDivElement>(null);
  const isNear = useIsNear(ref);
  // 窄屏一行可能有几千张，每段各刻一幅
  const art = useArt(pieces, height, isNear && !isNarrow, firstCover);
  return (
    <div
      ref={ref}
      data-shelf
      data-arriving={isArriving || undefined}
      data-art={art.style ? "" : undefined}
      className={styles.row}
      style={art.style}
    >
      {pieces.map((piece, index) => (
        <Piece
          key={piece.key}
          piece={piece}
          isPinned={piece.items.some(({ id }) => id === openId)}
          render={render}
          offsets={isNarrow ? undefined : art.at}
          height={height}
          firstCover={index === 0 ? firstCover : undefined}
        />
      ))}
      <div className={styles.rest} aria-hidden="true">
        <div className={styles.records} />
        <div className={styles.board} />
      </div>
    </div>
  );
}
