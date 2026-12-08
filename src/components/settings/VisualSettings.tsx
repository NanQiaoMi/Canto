"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Gauge, RotateCcw, X, Check, Activity } from "lucide-react";
import { Button, surfaceClassName } from "@/components/ui/base";
import {
  applyVisualQualityPreset,
  presetForLevel,
  VISUAL_PERFORMANCE_PRESETS,
  type VisualPerformancePreset,
} from "@/lib/visualization/quality";
import { usePerformanceV8Store } from "@/store/performanceV8Store";
import { useVisualSettingsStore } from "@/store/visualSettingsStore";

interface VisualSettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const visualModes = [
  {
    id: "heavy" as const,
    name: "磨砂玻璃",
    subtitle: "深度磨砂层级",
    description: "保留完整浮层磨砂与柔和投影，呈现清晰空间层次",
    blur: 30,
    shadow: 25,
    speed: 0.8,
    perspective: 600,
  },
  {
    id: "light" as const,
    name: "轻盈通透",
    subtitle: "均衡高频响应",
    description: "适度模糊与低运算开销，保障轻快流畅的界面交互",
    blur: 10,
    shadow: 10,
    speed: 1.2,
    perspective: 1000,
  },
  {
    id: "minimal" as const,
    name: "极简纯享",
    subtitle: "纯净低耗电",
    description: "移除多余模糊与阴影开销，优先响应速度与续航",
    blur: 0,
    shadow: 0,
    speed: 1.5,
    perspective: 1200,
  },
];

const performancePresetMeta: Record<string, { title: string; subtitle: string; desc: string }> = {
  cinematic: {
    title: "电影画质",
    subtitle: "60 FPS · 高清细节",
    desc: "完整粒子流场、光晕与空间运镜后处理",
  },
  balanced: {
    title: "均衡体验",
    subtitle: "30 FPS · 平滑流畅",
    desc: "稳定渲染帧率与适度粒子预算，兼顾流畅度与设备发热",
  },
  battery: {
    title: "省电模式",
    subtitle: "15 FPS · 极低功耗",
    desc: "轻量化粒子计算与精简后处理，适合移动及电池供电场景",
  },
};

function RangeControl({
  label,
  valueLabel,
  description,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  valueLabel: string;
  description?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between items-baseline gap-2">
        <div className="min-w-0">
          <span className="text-body font-medium text-fg">{label}</span>
          {description && (
            <span className="text-caption text-fg-tertiary ml-2 hidden sm:inline">
              {description}
            </span>
          )}
        </div>
        <span className="font-mono text-fg font-medium text-body shrink-0">{valueLabel}</span>
      </div>
      <div className="relative flex items-center py-1">
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer accent-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60"
        />
      </div>
    </div>
  );
}

export const VisualSettingsPanel: React.FC<VisualSettingsPanelProps> = ({ isOpen, onClose }) => {
  const blurIntensity = useVisualSettingsStore((state) => state.blurIntensity);
  const shadowDepth = useVisualSettingsStore((state) => state.shadowDepth);
  const animationSpeed = useVisualSettingsStore((state) => state.animationSpeed);
  const perspectiveIntensity = useVisualSettingsStore((state) => state.perspectiveIntensity);
  const visualMode = useVisualSettingsStore((state) => state.visualMode);
  const setBlurIntensity = useVisualSettingsStore((state) => state.setBlurIntensity);
  const setShadowDepth = useVisualSettingsStore((state) => state.setShadowDepth);
  const setAnimationSpeed = useVisualSettingsStore((state) => state.setAnimationSpeed);
  const setPerspectiveIntensity = useVisualSettingsStore((state) => state.setPerspectiveIntensity);
  const setVisualMode = useVisualSettingsStore((state) => state.setVisualMode);
  const resetSettings = useVisualSettingsStore((state) => state.resetSettings);

  // S6-8c：config 是 visualRuntime 档位的只读投影；activePreset 由 config.level 派生。
  const config = usePerformanceV8Store((state) => state.config);
  const activePreset = presetForLevel(config.level);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handleChange = (event: MediaQueryListEvent) => setPrefersReducedMotion(event.matches);
    media.addEventListener?.("change", handleChange);
    return () => media.removeEventListener?.("change", handleChange);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const handleModeSelect = (mode: (typeof visualModes)[number]) => {
    setVisualMode(mode.id);
    setBlurIntensity(mode.blur);
    setShadowDepth(mode.shadow);
    setAnimationSpeed(mode.speed);
    setPerspectiveIntensity(mode.perspective);
  };

  const handlePerformancePreset = (preset: VisualPerformancePreset) => {
    applyVisualQualityPreset(preset);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 md:p-8 bg-black/60 select-none font-sans antialiased"
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="视觉效果与渲染性能"
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={{ type: "spring", stiffness: 350, damping: 30, mass: 0.8 }}
        onClick={(e) => e.stopPropagation()}
        className={`${surfaceClassName("float")} relative w-full max-w-[720px] overflow-hidden flex flex-col max-h-[88vh] text-fg`}
      >
        {/* 顶部标题栏 */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-line">
          <div>
            <h3 className="text-title font-semibold text-fg">视觉效果与渲染性能</h3>
            <p className="text-body text-fg-secondary mt-1">
              调节界面磨砂深度、渲染引擎负载与动画物理效果
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="关闭"
            icon={<X className="w-4 h-4" />}
          />
        </div>

        {/* 主体滚动区 */}
        <div className="px-6 py-6 overflow-y-auto space-y-7 flex-1 text-left custom-scrollbar">
          {/* 1. 界面视觉风格 */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-caption font-semibold text-fg-tertiary uppercase tracking-wider">
                界面视觉风格
              </span>
              <span className="text-caption text-fg-tertiary">即时生效</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {visualModes.map((mode) => {
                const isSelected = visualMode === mode.id;
                return (
                  <button
                    type="button"
                    key={mode.id}
                    aria-pressed={isSelected}
                    onClick={() => handleModeSelect(mode)}
                    className={`p-4 rounded-card text-left transition-colors relative border flex flex-col justify-between min-h-[112px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                      isSelected
                        ? "bg-white/[0.06] border-emphasis text-fg"
                        : "bg-surface-content border-line text-fg-secondary hover:border-white/20 hover:text-fg"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-subhead font-semibold text-fg">{mode.name}</span>
                        {isSelected && (
                          <span className="w-5 h-5 rounded-full bg-emphasis text-emphasis-contrast flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <span className="text-caption text-fg-secondary mt-0.5 block">
                        {mode.subtitle}
                      </span>
                    </div>
                    <p className="text-caption text-fg-tertiary leading-relaxed mt-3">
                      {mode.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. 渲染引擎性能档位 */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-caption font-semibold text-fg-tertiary uppercase tracking-wider">
                渲染引擎性能档位
              </span>
              <span className="px-2 py-0.5 rounded-control text-caption font-mono text-fg-secondary bg-surface-content border border-line">
                WebGL 2.0
              </span>
            </div>

            {prefersReducedMotion && (
              <div className="rounded-card border border-line bg-surface-content px-4 py-3 text-body text-warning">
                已启用系统「减弱动态效果」，部分高负载 3D 效果将自动平滑降级
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {VISUAL_PERFORMANCE_PRESETS.map((preset) => {
                const isActive = activePreset === preset.id;
                const meta = performancePresetMeta[preset.id] || {
                  title: preset.name,
                  subtitle: "预设档位",
                  desc: preset.description,
                };
                return (
                  <button
                    type="button"
                    key={preset.id}
                    aria-pressed={isActive}
                    onClick={() => handlePerformancePreset(preset.id)}
                    className={`p-4 rounded-card text-left transition-colors border flex flex-col justify-between min-h-[112px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                      isActive
                        ? "bg-white/[0.06] border-emphasis text-fg"
                        : "bg-surface-content border-line text-fg-secondary hover:border-white/20 hover:text-fg"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-subhead font-semibold text-fg">{meta.title}</span>
                        {isActive && (
                          <span className="w-5 h-5 rounded-full bg-emphasis text-emphasis-contrast flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <span className="text-caption text-fg-secondary mt-0.5 block">
                        {meta.subtitle}
                      </span>
                    </div>
                    <p className="text-caption text-fg-tertiary leading-relaxed mt-3">
                      {meta.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* 实时硬件指标看板 */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="p-4 rounded-card bg-surface-content border border-line flex items-center justify-between">
                <div>
                  <div className="text-caption text-fg-tertiary">目标渲染帧率</div>
                  <div className="text-title font-mono font-semibold text-fg mt-0.5">
                    {config.targetFPS} FPS
                  </div>
                </div>
                <Gauge className="w-4 h-4 text-fg-tertiary shrink-0" />
              </div>

              <div className="p-4 rounded-card bg-surface-content border border-line flex items-center justify-between">
                <div>
                  <div className="text-caption text-fg-tertiary">粒子计算预算</div>
                  <div className="text-title font-mono font-semibold text-fg mt-0.5">
                    {config.maxParticles.toLocaleString()}
                  </div>
                </div>
                <Activity className="w-4 h-4 text-fg-tertiary shrink-0" />
              </div>
            </div>
          </div>

          {/* 3. 参数自定义微调 */}
          <div className="space-y-3">
            <span className="text-caption font-semibold text-fg-tertiary uppercase tracking-wider px-0.5">
              参数自定义微调
            </span>

            <div className="p-5 rounded-card bg-surface-content border border-line space-y-5">
              <RangeControl
                label="界面磨砂景深"
                description="浮层模糊半径"
                valueLabel={`${blurIntensity} px`}
                value={blurIntensity}
                min={0}
                max={50}
                onChange={(val) => setBlurIntensity(val)}
              />
              <RangeControl
                label="环境阴影层次"
                description="浮层阴影扩散度"
                valueLabel={`${shadowDepth} px`}
                value={shadowDepth}
                min={0}
                max={40}
                onChange={(val) => setShadowDepth(val)}
              />
              <RangeControl
                label="动画阻尼速率"
                description="弹簧物理效果与过渡倍率"
                valueLabel={`${animationSpeed.toFixed(1)}x`}
                value={animationSpeed}
                min={0.5}
                max={2.0}
                step={0.1}
                onChange={(val) => setAnimationSpeed(val)}
              />
              <RangeControl
                label="3D 空间视差焦距"
                description="唱片架与粒子流场透视距离"
                valueLabel={`${perspectiveIntensity} px`}
                value={perspectiveIntensity}
                min={400}
                max={1500}
                step={50}
                onChange={(val) => setPerspectiveIntensity(val)}
              />
            </div>
          </div>
        </div>

        {/* 底部操作栏 */}
        <div className="px-6 py-4 border-t border-line flex items-center justify-between">
          <Button variant="ghost" onClick={resetSettings} icon={<RotateCcw className="w-4 h-4" />}>
            还原默认设置
          </Button>
          <Button variant="primary" onClick={onClose}>
            完成
          </Button>
        </div>
      </motion.div>
    </div>
  );
};
