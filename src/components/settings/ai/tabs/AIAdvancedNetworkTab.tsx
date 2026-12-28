"use client";

import React, { useState } from "react";
import { BarSlider, SwitchRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import { useAIStore, type AIConfig } from "@/store/aiStore";

interface AIAdvancedNetworkTabProps {
  config: AIConfig;
  onUpdate: (updates: Partial<AIConfig>) => void;
}

export const AIAdvancedNetworkTab: React.FC<AIAdvancedNetworkTabProps> = ({ config, onUpdate }) => {
  const timeout = config.timeout ?? 30000;
  const headers = config.customHeaders ?? {};
  const enableAutoFallback = useAIStore((state) => state.enableAutoFallback);
  const toggleAutoFallback = useAIStore((state) => state.toggleAutoFallback);
  const spareCount = useAIStore(
    (state) =>
      state.configs.filter((c) => c.id !== config.id && c.apiKey?.trim() && c.baseUrl?.trim())
        .length
  );
  const [name, setName] = useState("");
  const [value, setValue] = useState("");

  return (
    <div className="pt-4">
      <SwitchRow
        label="连不上时自动换一家"
        note={
          spareCount > 0
            ? `还有 ${spareCount} 家填好了密钥，可以顶上`
            : "现在没有别的填好密钥的服务，再添加一家才有得换"
        }
        checked={enableAutoFallback}
        onChange={toggleAutoFallback}
      />

      <h3 className={sheetStyles.group}>还没接到的</h3>
      <p className="pb-2 text-body text-soft">下面几项会记下来，但改了暂时没有区别</p>
      <SwitchRow
        label="一个字一个字地出来"
        checked={config.stream ?? true}
        onChange={(stream) => onUpdate({ stream })}
      />
      <BarSlider
        label="最多等多久"
        value={timeout / 1000}
        min={5}
        max={120}
        step={5}
        display={`${Math.round(timeout / 1000)} 秒`}
        onChange={(seconds) => onUpdate({ timeout: seconds * 1000 })}
      />
      <b className="block pt-4">随请求多带的内容</b>
      {Object.entries(headers).map(([key, text]) => (
        <div key={key} className={sheetStyles.row}>
          <div className={sheetStyles.text}>
            <b className={sheetStyles.name}>{key}</b>
            <span className={`${sheetStyles.note} truncate`}>{text}</span>
          </div>
          <Word
            aria-label={`去掉 ${key}`}
            onClick={() => {
              const rest = { ...headers };
              delete rest[key];
              onUpdate({ customHeaders: rest });
            }}
          >
            去掉
          </Word>
        </div>
      ))}
      <form
        className="flex flex-wrap items-end gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          onUpdate({ customHeaders: { ...headers, [name.trim()]: value.trim() } });
          setName("");
          setValue("");
        }}
      >
        <input
          aria-label="名字"
          placeholder="名字，如 X-Title"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={`${sheetStyles.field} min-w-0 flex-1 basis-32`}
        />
        <input
          aria-label="内容"
          placeholder="内容"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className={`${sheetStyles.field} min-w-0 flex-1 basis-32`}
        />
        <button type="submit" disabled={!name.trim()} className={sheetStyles.word}>
          加上
        </button>
      </form>
    </div>
  );
};
