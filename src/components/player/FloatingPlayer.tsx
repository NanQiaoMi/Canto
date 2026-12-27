"use client";

import React, { useEffect, useCallback, useState, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useAudioStore } from "@/store/audioStore";
import { seekTo } from "@/store/actions/playbackActions";
import { getPlaybackClockSnapshot } from "@/lib/playback/playbackClock";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { usePlayerStore } from "@/store/playerStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { FloatingCompactControlsState } from "./floating/FloatingCompactControlsState";
import {
  clampPillPosition,
  getDefaultPillPosition,
  type Point,
  type Size,
} from "./floating/floatingPosition";

const readViewport = (): Size =>
  typeof window === "undefined"
    ? { width: 1280, height: 800 }
    : { width: window.innerWidth, height: window.innerHeight };

export interface FloatingPlayerProps {
  className?: string;
  /** 浮动层门控：false 时浮动画布循环停表（视图/沉浸式切换）。 */
  active?: boolean;
}

export const FloatingPlayer: React.FC<FloatingPlayerProps> = ({
  className = "",
  active = true,
}) => {
  const prefersReducedMotion = useReducedMotion() === true;
  // S6-4: 身份字段 currentSong 读 playerStore（audioStore 仅剩兼容投影）
  const currentSong = usePlayerStore((state) => state.currentSong);

  const _isPlaying = usePlaybackClock((state) => state.isPlaying);

  const _setIsPlaying = useAudioStore((state) => state.setIsPlaying);
  // S6-4: 混音字段读 playerStore
  const volume = usePlayerStore((state) => state.volume);
  const setVolume = usePlayerStore((state) => state.setVolume);
  const toggleMute = usePlayerStore((state) => state.toggleMute);
  const setCurrentView = useUiShellStore((state) => state.setCurrentView);

  // 物理拖拽坐标管理：未拖动过时停在左下角；拖动后记住位置，窗口缩放时收回可视范围
  const [viewport, setViewport] = useState<Size>(readViewport);
  const [draggedPosition, setDraggedPosition] = useState<Point | null>(null);
  const position = draggedPosition
    ? clampPillPosition(draggedPosition, viewport)
    : getDefaultPillPosition(viewport);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const elementStartPosRef = useRef<Point>({ x: 0, y: 0 });

  useEffect(() => {
    const handleResize = () => setViewport(readViewport());
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handlePointerDown = useCallback(
    (clientX: number, clientY: number) => {
      setIsDragging(true);
      dragStartPosRef.current = { x: clientX, y: clientY };
      elementStartPosRef.current = { x: position.x, y: position.y };

      const handlePointerMove = (e: MouseEvent | TouchEvent) => {
        const curX = "touches" in e ? e.touches[0].clientX : (e as MouseEvent).clientX;
        const curY = "touches" in e ? e.touches[0].clientY : (e as MouseEvent).clientY;
        const dx = curX - dragStartPosRef.current.x;
        const dy = curY - dragStartPosRef.current.y;

        // 限制在屏幕可视范围内
        setDraggedPosition(
          clampPillPosition(
            { x: elementStartPosRef.current.x + dx, y: elementStartPosRef.current.y + dy },
            readViewport()
          )
        );
      };

      const handlePointerUp = () => {
        setIsDragging(false);
        window.removeEventListener("mousemove", handlePointerMove);
        window.removeEventListener("mouseup", handlePointerUp);
        window.removeEventListener("touchmove", handlePointerMove);
        window.removeEventListener("touchend", handlePointerUp);
      };

      window.addEventListener("mousemove", handlePointerMove);
      window.addEventListener("mouseup", handlePointerUp);
      window.addEventListener("touchmove", handlePointerMove, { passive: true });
      window.addEventListener("touchend", handlePointerUp);
    },
    [position.x, position.y]
  );

  const dragHandlers = {
    onMouseDown: (e: React.MouseEvent) => {
      if ((e.target as HTMLElement).closest("button, a, input, .control-interactive")) return;
      handlePointerDown(e.clientX, e.clientY);
    },
    onTouchStart: (e: React.TouchEvent) => {
      if ((e.target as HTMLElement).closest("button, a, input, .control-interactive")) return;
      if (e.touches.length > 0) {
        handlePointerDown(e.touches[0].clientX, e.touches[0].clientY);
      }
    },
  };

  // 全局快捷键
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }

      if (e.shiftKey) {
        const { currentTime: curTime, duration: totalDur } = getPlaybackClockSnapshot();
        if (e.code === "ArrowLeft") {
          e.preventDefault();
          seekTo(Math.max(0, curTime - 5));
        } else if (e.code === "ArrowRight") {
          e.preventDefault();
          seekTo(Math.min(totalDur || 100, curTime + 5));
        } else if (e.code === "ArrowUp") {
          e.preventDefault();
          setVolume(Math.min(1, volume + 0.05));
        } else if (e.code === "ArrowDown") {
          e.preventDefault();
          setVolume(Math.max(0, volume - 0.05));
        }
      }

      if ((e.key === "m" || e.key === "M") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        toggleMute();
      }
    },
    [volume, setVolume, toggleMute]
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  if (!currentSong) return null;

  return (
    <motion.aside
      aria-label="悬浮音乐播放器"
      className={`fixed z-30 select-none ${className}`}
      style={{
        left: position.x,
        top: position.y,
        touchAction: "none",
        willChange: isDragging ? "left, top" : "auto",
      }}
      initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.95, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.95, y: 12 }}
      transition={
        prefersReducedMotion ? { duration: 0.01 } : { type: "spring", stiffness: 420, damping: 28 }
      }
    >
      {/* 唯一常驻 360px 单例胶囊控制器 (彻底杜绝多实例重叠) */}
      <FloatingCompactControlsState
        onExpandFull={() => setCurrentView("player")}
        onCollapseToMini={() => {}}
        dragHandlers={dragHandlers}
        showGlow
        active={active}
      />
    </motion.aside>
  );
};

export default FloatingPlayer;
