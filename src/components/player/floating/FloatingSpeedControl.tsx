"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Minus, Plus } from "lucide-react";
import { usePlayerStore } from "@/store/playerStore";
import { getPlayerPlaybackRate } from "@/store/actions/playbackActions";
import { useUIStore } from "@/store/uiStore";

export interface FloatingSpeedControlProps {
  className?: string;
  menuPosition?: "top" | "bottom";
  buttonSize?: "sm" | "md";
}

const SPEED_PRESETS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];

export const FloatingSpeedControl: React.FC<FloatingSpeedControlProps> = ({
  className = "",
  menuPosition = "top",
  buttonSize = "sm",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // S6-4: 倍速读 playerStore（audioStore 同名字段仅为兼容投影）
  const playbackRate = usePlayerStore((state) => state.playbackRate) || 1.0;

  const setPlaybackRate = usePlayerStore((state) => state.setPlaybackRate);
  const resetPlaybackRate = usePlayerStore((state) => state.resetPlaybackRate);
  const showToast = useUIStore((state) => state.showToast);

  const isCustomSpeed = Math.abs(playbackRate - 1.0) > 0.01;

  // 单击展开/收起，双击一键极速恢复原速
  const clickTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleButtonClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (clickTimeoutRef.current) {
      clearTimeout(clickTimeoutRef.current);
      clickTimeoutRef.current = null;
      if (isCustomSpeed) {
        resetPlaybackRate();
        showToast?.("播放速度已恢复: 1.00x (原速)", "info", 2000);
      } else {
        setIsOpen((prev) => !prev);
      }
      return;
    }

    clickTimeoutRef.current = setTimeout(() => {
      clickTimeoutRef.current = null;
      setIsOpen((prev) => !prev);
    }, 240);
  };

  const handleSelectSpeed = useCallback(
    (speed: number) => {
      setPlaybackRate(speed);
      showToast?.(`播放速度: ${speed.toFixed(2)}x`, "info", 1800);
    },
    [setPlaybackRate, showToast]
  );

  const handleStepSpeed = useCallback(
    (delta: number) => {
      const current = getPlayerPlaybackRate();
      const next = Math.max(0.5, Math.min(2.0, Math.round((current + delta) * 100) / 100));
      setPlaybackRate(next);
      showToast?.(`播放速度: ${next.toFixed(2)}x`, "info", 1500);
    },
    [setPlaybackRate, showToast]
  );

  const handleReset = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      resetPlaybackRate();
      showToast?.("播放速度已恢复: 1.00x (原速)", "info", 2000);
    },
    [resetPlaybackRate, showToast]
  );

  // Click outside 与 Escape 键自动平滑收起
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const sizeClasses = buttonSize === "sm" ? "h-8 min-w-8" : "h-10 min-w-10";

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex items-center ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        data-testid="floating-speed-trigger"
        onClick={handleButtonClick}
        aria-expanded={isOpen}
        className={`control-interactive ${sizeClasses} flex items-center justify-center text-subhead font-bold tabular-nums transition-colors ${
          isOpen || isCustomSpeed ? "text-emphasis" : "text-fg-secondary hover:text-fg"
        }`}
        title={
          isCustomSpeed
            ? `当前倍速: ${playbackRate.toFixed(2)}x (点击调速，双击恢复原速)`
            : "播放速度 (点击调速)"
        }
        aria-label="播放速度调节"
      >
        {Number(playbackRate.toFixed(2))}x
      </button>

      {isOpen && (
        <div
          data-testid="floating-speed-menu"
          className={`absolute ${
            menuPosition === "top" ? "bottom-full mb-3" : "top-full mt-3"
          } -right-10 z-50 flex w-[300px] select-none flex-col gap-3 rounded-float border border-line-strong bg-surface-float p-4 text-fg shadow-float`}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between text-subhead">
            <span className="font-bold">播放速度</span>
            {isCustomSpeed ? (
              <button
                type="button"
                data-testid="speed-reset-button"
                onClick={handleReset}
                className="word-line border-b text-body text-fg-secondary [--line-height:3px] hover:text-fg"
                title="恢复为 1.00x 原速"
              >
                {playbackRate.toFixed(2)}x，恢复原速
              </button>
            ) : (
              <span className="text-body tabular-nums text-fg-secondary">1.00x</span>
            )}
          </div>

          <div className="grid grid-cols-6 gap-1">
            {SPEED_PRESETS.map((speed) => {
              const isSelected = Math.abs(playbackRate - speed) < 0.01;
              return (
                <button
                  key={speed}
                  type="button"
                  data-testid={`speed-preset-${speed}`}
                  onClick={() => handleSelectSpeed(speed)}
                  aria-pressed={isSelected}
                  className={`rounded-control border py-1.5 text-body font-semibold tabular-nums transition-colors ${
                    isSelected
                      ? "border-transparent bg-emphasis text-emphasis-contrast"
                      : "border-line-strong text-fg-secondary hover:text-fg"
                  }`}
                >
                  {speed}x
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="speed-step-minus"
              onClick={() => handleStepSpeed(-0.05)}
              className="flex h-7 w-7 flex-none items-center justify-center text-fg-secondary hover:text-fg"
              title="减慢 0.05x"
            >
              <Minus className="h-4 w-4" />
            </button>
            <input
              type="range"
              min="0.5"
              max="2.0"
              step="0.05"
              value={playbackRate}
              aria-label="播放速度"
              data-testid="speed-slider"
              onChange={(e) => setPlaybackRate(parseFloat(e.target.value))}
              className="h-1 min-w-0 flex-1 cursor-pointer appearance-none bg-line-strong"
            />
            <button
              type="button"
              data-testid="speed-step-plus"
              onClick={() => handleStepSpeed(0.05)}
              className="flex h-7 w-7 flex-none items-center justify-center text-fg-secondary hover:text-fg"
              title="加快 0.05x"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default FloatingSpeedControl;
