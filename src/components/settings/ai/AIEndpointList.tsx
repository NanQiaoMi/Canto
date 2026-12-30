"use client";

import React, { useState } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { SongRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import type { AIConfig } from "@/store/aiStore";
import { detectProviderFromUrl, findPresetById } from "./providerPresets";
import { CATEGORY_OPTIONS, type CategoryFilter } from "./types";

interface AIEndpointListProps {
  configs: AIConfig[];
  activeConfigId: string | null;
  selectedConfigId: string | null;
  onSelect: (id: string | null) => void;
  onActivate: (id: string) => void;
  onTest: (id: string) => void;
  /** 展开的那一家下面的内容 */
  children: React.ReactNode;
}

export function connectionText(config: AIConfig): string {
  if (config.status === "testing") return "正在测";
  if (config.status === "online") return config.latency ? `连得上，${config.latency}ms` : "连得上";
  if (config.status === "offline") return "连不上";
  return "没测过";
}

/** 填过的 AI 服务，一家一行；点一行，在它下面展开 */
export const AIEndpointList: React.FC<AIEndpointListProps> = ({
  configs,
  activeConfigId,
  selectedConfigId,
  onSelect,
  onActivate,
  onTest,
  children,
}) => {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const text = query.trim().toLowerCase();

  const shown = configs.filter((config) => {
    const preset = findPresetById(config.providerId) || detectProviderFromUrl(config.baseUrl);
    return (
      (category === "all" || preset.category === category) &&
      (!text ||
        [config.name, config.model, config.baseUrl].some((part) =>
          part.toLowerCase().includes(text)
        ))
    );
  });

  return (
    <>
      <div className="mb-4 mt-2 shrink-0 space-y-3">
        <input
          type="search"
          aria-label="找一家填过的服务"
          placeholder="按名字或模型找"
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
      {shown.map((config) => {
        const isOpen = config.id === selectedConfigId;
        const isActive = config.id === activeConfigId;
        return (
          <React.Fragment key={config.id}>
            <SongRow
              noCover
              title={config.name || "没起名字"}
              note={[
                isActive && "正在用",
                config.model || "没选模型",
                config.keyRejectedAt && "你的密钥失效，先用着自带的",
              ]
                .filter(Boolean)
                .join("，")}
              current={isOpen}
              meta={connectionText(config)}
              onClick={() => onSelect(isOpen ? null : config.id)}
              tools={
                <>
                  {!isActive && <Word onClick={() => onActivate(config.id)}>用这个</Word>}
                  <Word disabled={config.status === "testing"} onClick={() => onTest(config.id)}>
                    测一下
                  </Word>
                </>
              }
            />
            {isOpen && children}
          </React.Fragment>
        );
      })}
      {shown.length === 0 && (
        <EmptyNote
          art={configs.length === 0 ? "record" : "lens"}
          title={configs.length === 0 ? "还没有填过 AI 服务" : "没有找到"}
          hint={
            configs.length === 0
              ? "先添加一家，填上它给你的密钥就能用。"
              : "换个词，或者看全部分类。"
          }
        />
      )}
    </>
  );
};
