"use client";

import React, { useEffect, useState } from "react";
import { SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import {
  applyVisualQualityPreset,
  presetForTier,
  VISUAL_PERFORMANCE_PRESETS,
} from "@/lib/visualization/quality";
import { usePerformanceV8Store } from "@/store/performanceV8Store";

interface VisualSettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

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

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="画面效果" width={620}>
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
      </div>
    </SideSheet>
  );
};
