"use client";

import React, { useEffect, useEffectEvent, useRef, useState } from "react";
import { Word } from "@/components/paper/SideSheet";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { followFinger } from "@/lib/touch/followFinger";
import styles from "./Booklet.module.css";

export interface BookletPage {
  id: string;
  /** 目录里的名字 */
  name: string;
  content: React.ReactNode;
}

/** 够宽就摊开两页，窄了一次一页 */
const WIDE = "(min-width: 900px) and (min-height: 560px)";
/** 翻过这么多就算翻过去，不到就落回来 */
const ENOUGH = 0.3;
const FLING_SPEED = 0.5;
/** 焦点在这些东西上时，左右键归它们 */
const OWN_KEYS = '[role="slider"], input, select, textarea';

/** 不再跟着手指，回到样式表说的位置 */
const letGo = ({ style }: HTMLElement) => {
  for (const name of ["transition", "z-index", "--turn"]) style.removeProperty(name);
};

/**
 * 能翻页的小册子。每张纸绕书脊转；宽屏正反两面都印，窄屏只印正面。
 * 按钮、目录、左右键和手指左右划都能翻。
 */
export function Booklet({ pages, label }: { pages: BookletPage[]; label: string }) {
  const isWide = useMediaQuery(WIDE);
  const stageRef = useRef<HTMLDivElement>(null);
  const [pageId, setPageId] = useState(pages[0].id);
  // 换了时间段，这一页可能没有了，就回到封面
  const page = Math.max(
    0,
    pages.findIndex((item) => item.id === pageId)
  );

  const sheets: BookletPage[][] = isWide
    ? Array.from({ length: Math.ceil(pages.length / 2) }, (_, i) => pages.slice(i * 2, i * 2 + 2))
    : pages.map((item) => [item]);
  // 翻过去了几张纸
  const turned = isWide ? Math.ceil(page / 2) : page;
  const last = isWide ? Math.floor(pages.length / 2) : pages.length - 1;
  const firstOpen = isWide ? Math.max(0, turned * 2 - 1) : page;
  const open = pages.slice(firstOpen, isWide && turned > 0 ? turned * 2 + 1 : firstOpen + 1);

  const turnTo = (next: number) => {
    const count = Math.min(last, Math.max(0, next));
    if (count === turned) return;
    const stage = stageRef.current;
    // 焦点留在翻走的那页上，之后的按键就没人接了
    if (stage?.contains(document.activeElement)) {
      stage.closest<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true });
    }
    setPageId(pages[isWide ? Math.max(0, count * 2 - 1) : count].id);
  };

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if ((event.target as Element).closest(OWN_KEYS)) return;
    const next: Record<string, number> = {
      ArrowLeft: turned - 1,
      ArrowRight: turned + 1,
      Home: 0,
      End: last,
    };
    if (!(event.key in next)) return;
    event.preventDefault();
    // 不然播放进度也跟着走
    event.stopPropagation();
    turnTo(next[event.key]);
  });

  const leafOf = (index: number) =>
    stageRef.current?.querySelector<HTMLElement>(`[data-leaf="${index}"]`) ?? null;

  const handleDrag = useEffectEvent((offset: number) => {
    const isNext = offset < 0;
    const away = leafOf(isNext ? turned - 1 : turned);
    if (away) letGo(away);
    const leaf = leafOf(isNext ? turned : turned - 1);
    if (!leaf || (isNext && turned >= last)) return;
    const share = Math.min(1, Math.abs(offset) / leaf.offsetWidth);
    leaf.style.transition = "none";
    leaf.style.zIndex = "99";
    leaf.style.setProperty("--turn", `${-180 * (isNext ? share : 1 - share)}deg`);
  });

  const handleDrop = useEffectEvent((offset: number, speed: number) => {
    const isNext = offset < 0;
    const leaf = leafOf(isNext ? turned : turned - 1);
    if (!leaf) return;
    const share = Math.abs(offset) / leaf.offsetWidth;
    const isFlung = Math.abs(speed) > FLING_SPEED && speed < 0 === isNext;
    // 先认下现在的角度，再从这里接着转
    void leaf.offsetWidth;
    letGo(leaf);
    if (share > ENOUGH || (isFlung && share > 0.05)) turnTo(turned + (isNext ? 1 : -1));
  });

  useEffect(() => {
    const stage = stageRef.current;
    const dialog = stage?.closest<HTMLElement>('[role="dialog"]');
    if (!stage) return;
    const stop = followFinger(stage, {
      way: (target) => (target.closest(OWN_KEYS) ? null : "sideways"),
      onMove: (offset) => handleDrag(offset),
      onEnd: (offset, speed) => handleDrop(offset, speed),
    });
    const onKey = (event: KeyboardEvent) => handleKey(event);
    dialog?.addEventListener("keydown", onKey);
    return () => {
      stop();
      dialog?.removeEventListener("keydown", onKey);
    };
  }, []);

  // 合着的时候只有半边有纸，挪到正中
  const shift = !isWide ? 0 : turned === 0 ? -25 : turned * 2 >= pages.length ? 25 : 0;

  return (
    <>
      <div className={styles.scroll}>
        <div ref={stageRef} data-turns-sideways className={styles.stage}>
          <div
            role="group"
            aria-label={label}
            data-wide={isWide || undefined}
            className={styles.book}
            style={{ transform: `translateX(${shift}%)` }}
          >
            {sheets.map((sheet, index) => (
              <div
                key={sheet[0].id}
                data-leaf={index}
                data-turned={index < turned || undefined}
                className={styles.leaf}
                style={
                  {
                    "--order": index < turned ? index + 1 : sheets.length - index,
                  } as React.CSSProperties
                }
              >
                {[0, 1].map((side) => {
                  const item = sheet[side];
                  return (
                    <div
                      key={side}
                      data-page={item?.id}
                      inert={!item || !open.includes(item)}
                      // 合着的封面，点一下就翻开；键盘用「下一页」或右键
                      onClick={turned === 0 && index === 0 ? () => turnTo(1) : undefined}
                      className={side ? styles.back : styles.front}
                    >
                      {item?.content}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <nav aria-label="翻页" className={styles.nav}>
        <Word disabled={turned === 0} onClick={() => turnTo(turned - 1)}>
          上一页
        </Word>
        <div className={styles.names}>
          {pages.map((item, index) => (
            <button
              key={item.id}
              type="button"
              aria-current={open.includes(item) ? "page" : undefined}
              onClick={() => turnTo(isWide ? Math.ceil(index / 2) : index)}
              className={`word-line ${styles.nameWord}`}
            >
              {item.name}
            </button>
          ))}
        </div>
        <p className={styles.place} aria-live="polite">
          <b>{open.map((item) => item.name).join("、")}</b> 第 {firstOpen + open.length} 页，共{" "}
          {pages.length} 页
        </p>
        <Word disabled={turned === last} onClick={() => turnTo(turned + 1)}>
          下一页
        </Word>
      </nav>
    </>
  );
}
