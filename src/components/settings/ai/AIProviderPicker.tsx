"use client";

import React, { useState } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { SongRow, sheetStyles } from "@/components/paper/SideSheet";
import { PROVIDER_PRESETS } from "./providerPresets";
import { CATEGORY_OPTIONS, type CategoryFilter, type ProviderPreset } from "./types";

/** 挑一家 AI 服务，地址和模型会先填好 */
export const AIProviderPicker: React.FC<{ onPick: (preset: ProviderPreset) => void }> = ({
  onPick,
}) => {
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [query, setQuery] = useState("");
  const text = query.trim().toLowerCase();

  const shown = PROVIDER_PRESETS.filter(
    (preset) =>
      (category === "all" || preset.category === category) &&
      (!text ||
        [preset.name, preset.description, ...preset.tags].some((part) =>
          part.toLowerCase().includes(text)
        ))
  );

  return (
    <>
      <div className="my-4 shrink-0 space-y-3">
        <input
          type="search"
          aria-label="找一家服务"
          placeholder="找一家服务"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className={sheetStyles.field}
        />
        <TextTabs
          label="哪一类服务"
          value={category}
          options={CATEGORY_OPTIONS}
          onChange={setCategory}
        />
      </div>
      <div className={`${sheetStyles.body} pb-6`}>
        {shown.map((preset) => (
          <SongRow
            key={preset.id}
            noCover
            title={preset.name}
            note={preset.description}
            onClick={() => onPick(preset)}
          />
        ))}
        {shown.length === 0 && (
          <p className="py-6 text-soft">没有这一家。可以选「自定义」，自己填地址。</p>
        )}
      </div>
    </>
  );
};
