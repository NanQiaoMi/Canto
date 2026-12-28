"use client";

import React from "react";
import { SideSheet, SwitchRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import {
  useProfessionalModeStore,
  PROFESSIONAL_FEATURE_INFO,
  type ProfessionalFeature,
} from "@/store/professionalModeStore";

interface ProfessionalModeToggleProps {
  className?: string;
}

export const ProfessionalModeToggle: React.FC<ProfessionalModeToggleProps> = ({
  className = "",
}) => {
  const isProfessionalMode = useProfessionalModeStore((state) => state.isProfessionalMode);
  const toggleMode = useProfessionalModeStore((state) => state.toggleMode);

  return (
    <Word onClick={toggleMode} aria-pressed={isProfessionalMode} className={className}>
      {isProfessionalMode ? "专业模式" : "普通模式"}
    </Word>
  );
};

/** 「专业工具」那一页真的会看的几个开关 */
const TOOL_FEATURES: ProfessionalFeature[] = [
  "health-check",
  "format-converter",
  "cue-cutter",
  "fingerprint",
];
/** 名字和「专业工具」那一页对上 */
const TOOL_COPY: Partial<Record<ProfessionalFeature, { name: string; description: string }>> = {
  "health-check": { name: "曲库体检", description: "找出放不了、缺信息和重复的歌" },
  "format-converter": { name: "格式转换", description: "MP3、FLAC、WAV、AAC、OGG 互相转" },
  "cue-cutter": { name: "整轨切割", description: "把一整张专辑按 CUE 分割表切成单曲" },
  fingerprint: { name: "音频指纹", description: "靠声音认出重复的歌，还没做好" },
};
const OTHER_FEATURES = (Object.keys(PROFESSIONAL_FEATURE_INFO) as ProfessionalFeature[]).filter(
  (feature) => !TOOL_FEATURES.includes(feature)
);

interface ProfessionalModePanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ProfessionalModePanel: React.FC<ProfessionalModePanelProps> = ({
  isOpen,
  onClose,
}) => {
  const isProfessionalMode = useProfessionalModeStore((state) => state.isProfessionalMode);
  const setProfessionalMode = useProfessionalModeStore((state) => state.setProfessionalMode);
  const enabledFeatures = useProfessionalModeStore((state) => state.enabledFeatures);
  const toggleFeature = useProfessionalModeStore((state) => state.toggleFeature);
  const resetToDefaults = useProfessionalModeStore((state) => state.resetToDefaults);

  const renderSwitch = (feature: ProfessionalFeature) => {
    const { name, description } = TOOL_COPY[feature] ?? PROFESSIONAL_FEATURE_INFO[feature];
    return (
      <SwitchRow
        key={feature}
        label={name}
        note={description}
        checked={isProfessionalMode && enabledFeatures.has(feature)}
        disabled={!isProfessionalMode}
        onChange={() => toggleFeature(feature)}
      />
    );
  };

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="专业模式"
      width={620}
      actions={<Word onClick={resetToDefaults}>恢复默认</Word>}
    >
      <div className={`${sheetStyles.body} custom-scrollbar mt-4 pb-6`}>
        <SwitchRow
          label="打开专业模式"
          note="关掉之后，「专业工具」里的工具会收起来"
          checked={isProfessionalMode}
          onChange={setProfessionalMode}
        />
        <h3 className={sheetStyles.group}>「专业工具」里有哪些</h3>
        {TOOL_FEATURES.map(renderSwitch)}
        <h3 className={sheetStyles.group}>还没接到界面上</h3>
        <p className="pb-3 text-soft">这几项现在只会记住开关，打开也看不到变化。</p>
        {OTHER_FEATURES.map(renderSwitch)}
      </div>
    </SideSheet>
  );
};
