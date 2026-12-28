"use client";

import React, { useState } from "react";
import { Word, sheetStyles } from "@/components/paper/SideSheet";
import type { AIConfig } from "@/store/aiStore";
import { Field } from "../Field";
import { detectProviderFromUrl, findPresetById } from "../providerPresets";

interface AIConnectionTabProps {
  config: AIConfig;
  onUpdate: (updates: Partial<AIConfig>) => void;
  onFetchModels: () => Promise<string[]>;
  availableModels: string[];
  isFetchingModels: boolean;
}

export const AIConnectionTab: React.FC<AIConnectionTabProps> = ({
  config,
  onUpdate,
  onFetchModels,
  availableModels,
  isFetchingModels,
}) => {
  const [isKeyShown, setIsKeyShown] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [filter, setFilter] = useState("");
  const preset = findPresetById(config.providerId) || detectProviderFromUrl(config.baseUrl);

  const models = Array.from(new Set([...preset.recommendedModels, ...availableModels]));
  const shown = models.filter((model) => model.toLowerCase().includes(filter.toLowerCase()));

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(config.apiKey);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 1800);
    } catch {
      setIsCopied(false);
    }
  };

  return (
    <>
      <p className="pt-4 text-soft">
        {preset.description}
        {preset.docUrl && (
          <a
            href={preset.docUrl}
            target="_blank"
            rel="noreferrer"
            className={`${sheetStyles.word} ml-4 text-ink`}
          >
            去官网
          </a>
        )}
      </p>
      <Field
        label="名字"
        value={config.name}
        placeholder="自己认得就行"
        onChange={(event) => onUpdate({ name: event.target.value })}
      />
      <Field
        label="接口地址"
        value={config.baseUrl}
        placeholder="https://api.openai.com/v1"
        onChange={(event) => onUpdate({ baseUrl: event.target.value })}
        onBlur={() => {
          const url = config.baseUrl.trim();
          if (url) onUpdate({ baseUrl: /^https?:\/\//.test(url) ? url : `https://${url}` });
        }}
        words={<Word onClick={() => onUpdate({ baseUrl: preset.baseUrl })}>填官方地址</Word>}
      />
      <Field
        label="密钥"
        type={isKeyShown ? "text" : "password"}
        autoComplete="off"
        value={config.apiKey}
        placeholder="从官网申请，一般以 sk- 开头"
        onChange={(event) => onUpdate({ apiKey: event.target.value.trim() })}
        note="存在这个浏览器里，没有加密。问 AI 时会随请求发出去。"
        words={
          <>
            <Word aria-pressed={isKeyShown} onClick={() => setIsKeyShown(!isKeyShown)}>
              {isKeyShown ? "藏起来" : "显示"}
            </Word>
            <Word disabled={!config.apiKey} onClick={() => void copyKey()}>
              {isCopied ? "已复制" : "复制"}
            </Word>
          </>
        }
      />
      <Field
        label="模型"
        value={config.model}
        placeholder="从下面选，或直接填名字"
        onChange={(event) => onUpdate({ model: event.target.value })}
        words={
          <Word disabled={isFetchingModels || !config.apiKey} onClick={() => void onFetchModels()}>
            {isFetchingModels ? "正在拿" : "拿全部模型"}
          </Word>
        }
      />
      {models.length > 8 && (
        <input
          type="search"
          aria-label="找一个模型"
          placeholder={`在 ${models.length} 个里找`}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className={`${sheetStyles.box} mt-3`}
        />
      )}
      <div className="mt-3 flex max-h-56 flex-wrap gap-x-5 gap-y-2 overflow-y-auto">
        {shown.map((model) => (
          <Word
            key={model}
            aria-pressed={config.model === model}
            className="max-w-full truncate"
            onClick={() => onUpdate({ model })}
          >
            {model}
          </Word>
        ))}
        {models.length > 0 && shown.length === 0 && (
          <span className="text-soft">没有这个模型，可以直接在上面填。</span>
        )}
      </div>
    </>
  );
};
