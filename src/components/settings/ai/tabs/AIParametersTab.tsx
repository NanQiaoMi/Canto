"use client";

import React from "react";
import { PickRow } from "@/components/audio/AudioTool";
import { BarSlider, Word, sheetStyles } from "@/components/paper/SideSheet";
import type { AIConfig } from "@/store/aiStore";
import { PROMPT_PRESETS } from "../promptPresets";

interface AIParametersTabProps {
  config: AIConfig;
  onUpdate: (updates: Partial<AIConfig>) => void;
}

export const AIParametersTab: React.FC<AIParametersTabProps> = ({ config, onUpdate }) => {
  const temperature = config.temperature ?? 0.7;
  const topP = config.topP ?? 1;
  const maxTokens = config.maxTokens ?? 2048;
  const systemPrompt = config.systemPrompt ?? "";

  return (
    <>
      <div className="pt-4">
        <BarSlider
          label="随意程度"
          value={temperature}
          min={0}
          max={2}
          step={0.05}
          display={temperature.toFixed(2)}
          onChange={(value) => onUpdate({ temperature: value })}
        />
        <p className="pb-2 text-body text-soft">越小越稳，越大越有意外</p>
        <BarSlider
          label="最长回答"
          value={maxTokens}
          min={256}
          max={8192}
          step={256}
          display={maxTokens}
          onChange={(value) => onUpdate({ maxTokens: value })}
        />
        <BarSlider
          label="用词范围"
          value={topP}
          min={0.05}
          max={1}
          step={0.05}
          display={topP.toFixed(2)}
          onChange={(value) => onUpdate({ topP: value })}
        />
        <p className="text-body text-soft">「用词范围」会记下来，但还没接到，改了暂时没有区别</p>
      </div>

      <h3 className={sheetStyles.group}>让它用什么口吻</h3>
      <p className="pb-2 text-body text-soft">现在只在「试一试」里有用，「AI 找歌」有自己的说法</p>
      {PROMPT_PRESETS.map((preset) => (
        <PickRow
          key={preset.id}
          title={preset.title}
          note={preset.description}
          picked={systemPrompt === preset.systemPrompt}
          onClick={() =>
            onUpdate({ systemPrompt: preset.systemPrompt, temperature: preset.temperature })
          }
        />
      ))}
      <div className="flex items-baseline justify-between gap-4 pb-2 pt-4">
        <label htmlFor="ai-system-prompt" className="font-bold">
          自己写
        </label>
        <Word disabled={!systemPrompt} onClick={() => onUpdate({ systemPrompt: "" })}>
          清空
        </Word>
      </div>
      <textarea
        id="ai-system-prompt"
        rows={5}
        value={systemPrompt}
        onChange={(event) => onUpdate({ systemPrompt: event.target.value })}
        placeholder="比如：回答短一点，多说编曲"
        className={`${sheetStyles.box} resize-none`}
      />
    </>
  );
};
