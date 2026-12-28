"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { motion, useMotionValue } from "framer-motion";
import { Radar } from "lucide-react";
import { useEmotionStore } from "@/store/emotionStore";
import { usePlayerStore } from "@/store/playerStore";
import { estimateSongEmotion } from "@/lib/emotion/localEmotionEstimator";
import { toast } from "@/components/shared/GlassToast";
import { WIDGET_BUTTON_CLASS, WidgetPopover } from "@/components/widgets/WidgetPopover";

const DEBOUNCE_TIME = 500;
const RADAR_SIZE = 200;
const DEFAULT_EMOTION = { x: 0, y: 0 };

const QUADRANT_LABELS = {
  Q1: "高能明亮",
  Q2: "忧郁阴影",
  Q3: "平静低沉",
  Q4: "欢快明亮",
};

function getQuadrant(x: number, y: number): keyof typeof QUADRANT_LABELS {
  if (x >= 0 && y >= 0) return "Q1";
  if (x < 0 && y >= 0) return "Q2";
  if (x < 0 && y < 0) return "Q3";
  return "Q4";
}

export const GlassRadarWidget: React.FC = () => {
  const globalEmotion = useEmotionStore((state) => state.globalEmotion);
  const setGlobalEmotion = useEmotionStore((state) => state.setGlobalEmotion);
  const emotionMap = useEmotionStore((state) => state.emotionMap);
  const saveSongEmotion = useEmotionStore((state) => state.saveSongEmotion);
  const currentSong = usePlayerStore((state) => state.currentSong);

  const currentEmotion = useMemo(
    () =>
      currentSong
        ? emotionMap[currentSong.id] || estimateSongEmotion(currentSong)
        : globalEmotion || DEFAULT_EMOTION,
    [currentSong, emotionMap, globalEmotion]
  );

  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  const x = useMotionValue(currentEmotion.x * (RADAR_SIZE / 2));
  const y = useMotionValue(-currentEmotion.y * (RADAR_SIZE / 2));

  useEffect(() => {
    x.set(currentEmotion.x * (RADAR_SIZE / 2));
    y.set(-currentEmotion.y * (RADAR_SIZE / 2));
  }, [currentEmotion, x, y]);

  const handleDragEnd = useCallback(() => {
    const finalX = x.get() / (RADAR_SIZE / 2);
    const finalY = -y.get() / (RADAR_SIZE / 2);

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);

    debounceTimerRef.current = setTimeout(() => {
      if (currentSong) {
        saveSongEmotion(currentSong.id, finalX, finalY, undefined, "manual");
        const q = getQuadrant(finalX, finalY);
        toast.success(`已标记为${QUADRANT_LABELS[q]}`);
      } else {
        setGlobalEmotion({ x: finalX, y: finalY });
        toast.success("已更新全局情绪偏好");
      }
    }, DEBOUNCE_TIME);
  }, [x, y, currentSong, saveSongEmotion, setGlobalEmotion]);

  const currentQuadrant = getQuadrant(currentEmotion.x, currentEmotion.y);

  return (
    <>
      <button
        type="button"
        aria-label="情绪标记"
        title="情绪标记"
        aria-expanded={anchor !== null}
        onClick={(e) => {
          const button = e.currentTarget;
          setAnchor((prev) => (prev ? null : button));
        }}
        className={WIDGET_BUTTON_CLASS}
      >
        <Radar className="w-5 h-5" />
      </button>

      <WidgetPopover
        anchor={anchor}
        label="情绪偏好矩阵"
        width={RADAR_SIZE + 34}
        height={290}
        onClose={close}
      >
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h3 className="text-body font-semibold text-fg">情绪偏好矩阵</h3>
          {currentSong && (
            <span className="text-caption text-fg-secondary">
              {QUADRANT_LABELS[currentQuadrant]}
            </span>
          )}
        </div>
        <div
          className="relative overflow-hidden rounded-card border border-line bg-white/[0.04]"
          style={{ width: RADAR_SIZE, height: RADAR_SIZE }}
        >
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="absolute w-px h-full bg-white/10" />
            <div className="absolute h-px w-full bg-white/10" />
          </div>
          {/* 与 getQuadrant 一致：右上、左上、左下、右下 */}
          <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 p-2 pointer-events-none text-caption text-fg-tertiary">
            <span>{QUADRANT_LABELS.Q2}</span>
            <span className="text-right">{QUADRANT_LABELS.Q1}</span>
            <span className="self-end">{QUADRANT_LABELS.Q3}</span>
            <span className="self-end text-right">{QUADRANT_LABELS.Q4}</span>
          </div>
          <motion.div
            drag
            dragMomentum={false}
            dragConstraints={{
              left: -RADAR_SIZE / 2,
              right: RADAR_SIZE / 2,
              top: -RADAR_SIZE / 2,
              bottom: RADAR_SIZE / 2,
            }}
            dragElastic={0}
            onDragEnd={handleDragEnd}
            style={{ x, y }}
            className="absolute top-1/2 left-1/2 -mt-3 -ml-3 flex h-6 w-6 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
          >
            <span className="h-3 w-3 rounded-full bg-emphasis shadow-glow" />
          </motion.div>
        </div>
        <p className="mt-2 text-caption text-fg-tertiary">拖动圆点标记</p>
      </WidgetPopover>
    </>
  );
};
