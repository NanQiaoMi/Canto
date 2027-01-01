"use client";

import React, { useCallback, useRef, useState } from "react";
import { Word } from "@/components/paper/SideSheet";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { WidgetPopover } from "@/components/widgets/WidgetPopover";
import { useAreaNames } from "@/lib/emotion/areaNames";
import { estimateSongEmotion, getEmotionSourceLabel } from "@/lib/emotion/localEmotionEstimator";
import { areaAt, areaCentre, MOOD_AREAS } from "@/lib/emotion/moodMap";
import { forgetPlace, placeSong } from "@/store/actions/emotionPlaceActions";
import { useEmotionStore } from "@/store/emotionStore";
import { usePanelStore } from "@/store/panelStore";
import { usePlayerStore } from "@/store/playerStore";
import styles from "./Widgets.module.css";

/** 方向键往哪边走：列、行 */
const STEPS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
const inside = (value: number, max: number) => Math.max(0, Math.min(max, value));

/** 给正在放的歌标情绪：九片和情绪矩阵同名同位置，点哪里就放在哪里 */
export function MoodMark() {
  const song = usePlayerStore((state) => state.currentSong);
  const saved = useEmotionStore((state) => (song ? state.emotionMap[song.id] : undefined));
  const openPanel = usePanelStore((state) => state.openPanel);
  const nameOf = useAreaNames();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  const mapRef = useRef<HTMLDivElement>(null);
  if (!song) return null;

  const spot = saved ?? estimateSongEmotion(song);
  const here = areaAt(spot);

  const place = (event: React.MouseEvent, index: number) => {
    const area = MOOD_AREAS[index];
    const box = mapRef.current?.getBoundingClientRect();
    // 键盘按下去没有落点，放在那一片的正中
    if (event.detail === 0 || !box?.width) {
      const { x, y } = areaCentre(area);
      placeSong(song.id, song.title, x, y);
      return;
    }
    placeSong(
      song.id,
      song.title,
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2
    );
  };

  const walk = (event: React.KeyboardEvent, index: number) => {
    const step = STEPS[event.key];
    if (!step) return;
    // 左右键在外面是快进快退
    event.preventDefault();
    event.stopPropagation();
    const column = inside((index % 3) + step[0], 2);
    const row = inside(Math.floor(index / 3) + step[1], 2);
    mapRef.current?.querySelectorAll("button")[row * 3 + column]?.focus();
  };

  return (
    <>
      <button
        type="button"
        aria-expanded={anchor !== null}
        className="word-line"
        onClick={(event) => {
          const button = event.currentTarget;
          setAnchor((open) => (open ? null : button));
        }}
      >
        情绪标记
      </button>

      <WidgetPopover anchor={anchor} label="情绪标记" width={340} height={440} onClose={close}>
        <div className={styles.head}>
          <h3>{nameOf(here)}</h3>
          <span role="status" className="text-soft">
            {getEmotionSourceLabel(spot.source)}
          </span>
        </div>
        <div className={`${styles.block} ${styles.mood}`}>
          有劲
          <div className={styles.moodRow}>
            <span>低沉</span>
            <div ref={mapRef} role="group" aria-label="这首歌放在哪一片" className={styles.map}>
              {MOOD_AREAS.map((area, index) => (
                <button
                  key={area.id}
                  type="button"
                  aria-pressed={area.id === here.id}
                  tabIndex={area.id === here.id ? 0 : -1}
                  onClick={(event) => place(event, index)}
                  onKeyDown={(event) => walk(event, index)}
                >
                  {nameOf(area)}
                </button>
              ))}
              <span
                className={styles.pin}
                aria-hidden="true"
                style={{
                  left: `clamp(15px, ${((spot.x + 1) / 2) * 100}%, 100% - 15px)`,
                  top: `clamp(15px, ${((1 - spot.y) / 2) * 100}%, 100% - 15px)`,
                }}
              >
                <CoverImage src={song.cover} alt="" sizes="26px" className="object-cover" />
              </span>
            </div>
            <span>明亮</span>
          </div>
          安静
        </div>
        <div className={`${styles.head} mt-4`}>
          {saved?.source === "manual" ? (
            <Word onClick={() => forgetPlace(song.id, song.title)}>放回估的位置</Word>
          ) : (
            <span className="text-soft">不对就点一下该在的地方</span>
          )}
          <Word
            onClick={() => {
              close();
              openPanel("emotionMatrix");
            }}
          >
            看情绪矩阵
          </Word>
        </div>
      </WidgetPopover>
    </>
  );
}
