"use client";

import React, { useEffect, useState } from "react";
import { BarSlider, SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import {
  applyVisualQualityPreset,
  presetForTier,
  VISUAL_PERFORMANCE_PRESETS,
} from "@/lib/visualization/quality";
import { usePerformanceV8Store } from "@/store/performanceV8Store";
import { useVisualSettingsStore } from "@/store/visualSettingsStore";

interface VisualSettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const MODES = [
  { id: "heavy", name: "厚重", blur: 30, shadow: 25, speed: 0.8, perspective: 600 },
  { id: "light", name: "轻盈", blur: 10, shadow: 10, speed: 1.2, perspective: 1000 },
  { id: "minimal", name: "极简", blur: 0, shadow: 0, speed: 1.5, perspective: 1200 },
] as const;

const PRESET_COPY: Record<string, { name: string; note: string }> = {
  cinematic: { name: "最好看", note: "跟着屏幕全速画，最清楚也最顺" },
  balanced: { name: "均衡", note: "每秒最多 30 帧，清楚，也不太发热" },
  battery: { name: "省电", note: "每秒最多 30 帧，画得粗一些，用电池时选这个" },
};

function ChoiceRow({
  name,
  note,
  isPicked,
  onPick,
}: {
  name: string;
  note?: string;
  isPicked: boolean;
  onPick: () => void;
}) {
  return (
    <div className={sheetStyles.row}>
      <div className={sheetStyles.text}>
        <b className={sheetStyles.name}>{name}</b>
        {note && <span className={sheetStyles.note}>{note}</span>}
      </div>
      <Word aria-label={`用${name}`} aria-pressed={isPicked} disabled={isPicked} onClick={onPick}>
        {isPicked ? "正在用" : "用这个"}
      </Word>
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
  // 卡的时候会自动降档，「正在用」仍然是选的那一档
  const picked = usePerformanceV8Store((state) => state.picked) ?? "high";
  const activePreset = presetForTier(picked);
  const isEased = config.level !== picked && config.level !== "high";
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

  const pickMode = (mode: (typeof MODES)[number]) => {
    setVisualMode(mode.id);
    setBlurIntensity(mode.blur);
    setShadowDepth(mode.shadow);
    setAnimationSpeed(mode.speed);
    setPerspectiveIntensity(mode.perspective);
  };

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="画面效果"
      width={620}
      actions={<Word onClick={resetSettings}>恢复默认</Word>}
    >
      <div className={`${sheetStyles.body} custom-scrollbar pb-6`}>
        <h3 className={sheetStyles.group}>可视化的画质</h3>
        {prefersReducedMotion && (
          <p className={`${sheetStyles.notice} mb-3`}>系统开着「减弱动态效果」，画面会自动放缓。</p>
        )}
        {VISUAL_PERFORMANCE_PRESETS.map((preset) => {
          const copy = PRESET_COPY[preset.id] ?? { name: preset.name, note: preset.description };
          return (
            <ChoiceRow
              key={preset.id}
              {...copy}
              isPicked={activePreset === preset.id}
              onPick={() => applyVisualQualityPreset(preset.id)}
            />
          );
        })}
        {isEased && (
          <p className="py-3 text-soft">刚才画得有点吃力，先画粗一点，顺了会自己调回来。</p>
        )}

        <h3 className={sheetStyles.group}>以前界面的磨砂和阴影</h3>
        <p className="pb-3 text-soft">现在的界面不用磨砂和阴影了，这几项会记住，但看不出变化。</p>
        {MODES.map((mode) => (
          <ChoiceRow
            key={mode.id}
            name={mode.name}
            isPicked={visualMode === mode.id}
            onPick={() => pickMode(mode)}
          />
        ))}
        <BarSlider
          label="磨砂"
          max={50}
          value={blurIntensity}
          display={blurIntensity}
          onChange={setBlurIntensity}
        />
        <BarSlider
          label="阴影"
          max={40}
          value={shadowDepth}
          display={shadowDepth}
          onChange={setShadowDepth}
        />
        <BarSlider
          label="动画快慢"
          min={0.5}
          max={2}
          step={0.1}
          value={animationSpeed}
          display={`${animationSpeed.toFixed(1)}x`}
          onChange={setAnimationSpeed}
        />
        <BarSlider
          label="立体感"
          min={400}
          max={1500}
          step={50}
          value={perspectiveIntensity}
          display={perspectiveIntensity}
          onChange={setPerspectiveIntensity}
        />
      </div>
    </SideSheet>
  );
};
