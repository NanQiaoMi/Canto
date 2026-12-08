"use client";

import React, { useEffect, useCallback, useMemo } from "react";
import { motion } from "framer-motion";
import { useEQStore, type EQPresetId } from "@/store/eqStore";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { AudioEngine } from "@/lib/audio/AudioEngine";
import { X, RotateCcw } from "lucide-react";
import { Button, Surface } from "@/components/ui/base";

export interface EQPresetUI {
  id: EQPresetId;
  name: string;
  nameEn: string;
  badge: string;
}

export const EQ_PRESETS_UI: EQPresetUI[] = [
  { id: "flat", name: "平坦", nameEn: "Flat", badge: "RAW" },
  { id: "pop", name: "流行", nameEn: "Pop", badge: "POP" },
  { id: "rock", name: "摇滚", nameEn: "Rock", badge: "ROCK" },
  { id: "classical", name: "古典", nameEn: "Classical", badge: "CLASSIC" },
  { id: "jazz", name: "爵士", nameEn: "Jazz", badge: "JAZZ" },
  { id: "vocal", name: "人声", nameEn: "Vocal", badge: "VOCAL" },
  { id: "light", name: "轻音乐", nameEn: "Light", badge: "ACOUSTIC" },
  { id: "bass", name: "重低音", nameEn: "Bass", badge: "BASS+" },
  { id: "treble", name: "高音增强", nameEn: "Treble", badge: "AIR+" },
];

const BAND_FREQUENCIES = [
  "32 Hz",
  "64 Hz",
  "125 Hz",
  "250 Hz",
  "500 Hz",
  "1 kHz",
  "2 kHz",
  "4 kHz",
  "8 kHz",
  "16 kHz",
];

const DEFAULT_EQ_BANDS_30: number[] = Array(30).fill(0);

interface AudioEqualizerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AudioEqualizer: React.FC<AudioEqualizerProps> = ({ isOpen, onClose }) => {
  const { audioElement } = useAudioPlayer();
  const setEQBands = useEQStore((state) => state.setEQBands);
  const currentEQPreset = useEQStore((state) => state.currentEQPreset);
  const eqBands = useEQStore((state) => state.eqBands);
  const loadEQPreset = useEQStore((state) => state.loadEQPreset);
  const bands = eqBands.length === 30 ? eqBands : DEFAULT_EQ_BANDS_30;
  const selectedPreset = currentEQPreset;

  const applyEQToAudio = useCallback(
    (gainValues: number[]) => {
      AudioEngine.getInstance().updateEQ(gainValues);
      setEQBands(gainValues);
    },
    [setEQBands]
  );

  useEffect(() => {
    if (audioElement && isOpen) {
      applyEQToAudio(bands);
    }
  }, [applyEQToAudio, bands, audioElement, isOpen]);

  const handleBandChange = useCallback(
    (index: number, value: number) => {
      const newBands = [...bands];
      newBands[index] = value;
      applyEQToAudio(newBands);
    },
    [applyEQToAudio, bands]
  );

  const handlePresetSelect = useCallback(
    (presetId: EQPresetId) => {
      loadEQPreset(presetId);
    },
    [loadEQPreset]
  );

  const handleReset = useCallback(() => {
    handlePresetSelect("flat");
  }, [handlePresetSelect]);

  const displayBands = bands.slice(0, 10);

  // 计算实时贝塞尔频率响应曲线路径 (SVG Bezier Path)
  const curvePath = useMemo(() => {
    const width = 640;
    const height = 90;
    const paddingX = 32;
    const usableWidth = width - paddingX * 2;
    const stepX = usableWidth / (displayBands.length - 1);
    const midY = height / 2;

    const points = displayBands.map((gain, i) => {
      const x = paddingX + i * stepX;
      // gain: -12 to +12, maps to midY + 36 to midY - 36
      const y = midY - (gain / 12) * 36;
      return { x, y };
    });

    if (points.length < 2) return "";

    let path = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cx1 = p0.x + (p1.x - p0.x) * 0.45;
      const cy1 = p0.y;
      const cx2 = p1.x - (p1.x - p0.x) * 0.45;
      const cy2 = p1.y;
      path += ` C ${cx1} ${cy1}, ${cx2} ${cy2}, ${p1.x} ${p1.y}`;
    }

    return path;
  }, [displayBands]);

  const areaPath = useMemo(() => {
    if (!curvePath) return "";
    return `${curvePath} L 608 90 L 32 90 Z`;
  }, [curvePath]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex select-none items-center justify-center bg-black/60 p-4 font-sans antialiased sm:p-6 md:p-8">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={{ type: "spring", stiffness: 350, damping: 30, mass: 0.8 }}
        className="relative flex max-h-[88vh] w-full max-w-[720px] flex-col"
      >
        <Surface
          level="float"
          role="dialog"
          aria-modal="true"
          aria-labelledby="audio-equalizer-title"
          className="flex max-h-[88vh] flex-col overflow-hidden text-fg"
        >
          {/* 顶部标题栏 */}
          <div className="flex items-center justify-between border-b border-line bg-gradient-to-b from-white/[0.04] to-transparent px-6 py-5 backdrop-blur-glass">
            <div>
              <h3 id="audio-equalizer-title" className="text-title font-semibold text-fg">
                音频均衡器
              </h3>
              <p className="mt-0.5 text-caption text-fg-tertiary">10 段双二阶频段增益</p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              aria-label="关闭"
              icon={<X className="h-4 w-4" />}
              className="h-8 w-8 px-0"
            />
          </div>

          {/* 主体滚动区 */}
          <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6 text-left">
            {/* 1. 实时频率响应曲线 */}
            <Surface
              level="content"
              className="relative space-y-3 overflow-hidden border border-line-strong p-5 shadow-raise backdrop-blur-glass"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white/[0.04] to-transparent"
              />
              <div className="relative flex items-center justify-between">
                <span className="text-subhead font-semibold text-fg">频率响应</span>
                <span className="rounded-control border border-sky-400/25 bg-sky-500/12 px-2 py-0.5 font-mono text-caption text-info">
                  10 段插值
                </span>
              </div>

              <div className="relative h-[90px] w-full overflow-hidden rounded-control border border-line bg-surface-base">
                {/* 零刻度参考线 */}
                <div className="absolute left-0 right-0 top-1/2 h-px bg-white/10" />
                <div className="absolute left-3 top-1.5 font-mono text-caption text-fg-tertiary">
                  +12 dB
                </div>
                <div className="absolute bottom-1.5 left-3 font-mono text-caption text-fg-tertiary">
                  -12 dB
                </div>
                <div className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-caption text-fg-secondary">
                  0 dB
                </div>

                {/* 动态 SVG 曲线 */}
                <svg className="h-full w-full" viewBox="0 0 640 90" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="eq-curve-stroke" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#60a5fa" />
                      <stop offset="100%" stopColor="#34d399" />
                    </linearGradient>
                    <linearGradient id="eq-curve-fill" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="rgba(96, 165, 250, 0.24)" />
                      <stop offset="100%" stopColor="rgba(52, 211, 153, 0.02)" />
                    </linearGradient>
                  </defs>
                  <path d={areaPath} fill="url(#eq-curve-fill)" />
                  <path
                    d={curvePath}
                    fill="none"
                    stroke="url(#eq-curve-stroke)"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </Surface>

            {/* 2. 调音预设 */}
            <div className="space-y-3">
              <span className="block text-subhead font-semibold text-fg">调音预设</span>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {EQ_PRESETS_UI.map((preset) => {
                  const isSelected = selectedPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handlePresetSelect(preset.id)}
                      className={`rounded-control border p-3 text-center backdrop-blur-glass transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                        isSelected
                          ? "border-sky-400/40 bg-sky-500/15 font-semibold text-fg shadow-glow"
                          : "border-line bg-surface-content/60 text-fg-secondary hover:border-line-strong hover:bg-surface-content hover:text-fg"
                      }`}
                    >
                      <div className="text-body">{preset.name}</div>
                      <div
                        className={`mt-0.5 font-mono text-caption ${
                          isSelected ? "text-info" : "text-fg-tertiary"
                        }`}
                      >
                        {preset.badge}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. 10 段频段垂直推子 */}
            <Surface
              level="content"
              className="space-y-4 border border-line-strong p-5 shadow-raise backdrop-blur-glass"
            >
              <div className="flex items-center justify-between px-2 font-mono text-caption text-fg-tertiary">
                <span>+12 dB</span>
                <span>0 dB</span>
                <span>-12 dB</span>
              </div>

              {/* 推子网格 */}
              <div className="grid grid-cols-10 gap-2 sm:gap-3">
                {displayBands.map((gain, index) => (
                  <div key={index} className="flex flex-col items-center gap-2.5">
                    <span
                      className={`font-mono text-caption font-semibold tabular-nums ${
                        gain > 0 ? "text-success" : gain < 0 ? "text-warning" : "text-fg-secondary"
                      }`}
                    >
                      {gain > 0 ? `+${gain}` : gain}
                    </span>

                    <div className="relative flex h-40 items-center justify-center">
                      <input
                        type="range"
                        min="-12"
                        max="12"
                        step="1"
                        value={gain}
                        aria-label={`${BAND_FREQUENCIES[index]} 增益`}
                        onChange={(e) => handleBandChange(index, parseInt(e.target.value, 10))}
                        className="h-36 w-2 cursor-pointer rounded-full bg-white/15 accent-emphasis focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60"
                        style={{
                          writingMode: "vertical-lr",
                          direction: "rtl",
                        }}
                      />
                    </div>

                    <span className="whitespace-nowrap font-mono text-caption text-fg-tertiary">
                      {BAND_FREQUENCIES[index]}
                    </span>
                  </div>
                ))}
              </div>
            </Surface>
          </div>

          {/* 底部操作栏 */}
          <div className="flex items-center justify-between border-t border-line px-6 py-4">
            <Button variant="ghost" onClick={handleReset} icon={<RotateCcw className="h-4 w-4" />}>
              还原默认
            </Button>
            <Button variant="primary" onClick={onClose}>
              完成
            </Button>
          </div>
        </Surface>
      </motion.div>
    </div>
  );
};
