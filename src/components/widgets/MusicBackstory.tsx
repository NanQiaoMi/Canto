"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { X, Loader2, Brain, RotateCcw } from "lucide-react";
import { useKnowledgeStore } from "@/store/knowledgeStore";
import { usePlayerStore } from "@/store/playerStore";
import { useLyricsCoverStore } from "@/store/lyricsCoverStore";
import { WIDGET_BUTTON_CLASS, WidgetPopover } from "@/components/widgets/WidgetPopover";

export const MusicBackstory: React.FC = () => {
  const currentSong = usePlayerStore((state) => state.currentSong);
  const backstories = useKnowledgeStore((state) => state.backstories);
  const metaphors = useKnowledgeStore((state) => state.metaphors);
  const isLoading = useKnowledgeStore((state) => state.isLoading);
  const fetchBackstory = useKnowledgeStore((state) => state.fetchBackstory);
  const fetchMetaphors = useKnowledgeStore((state) => state.fetchMetaphors);
  const lastRawResponse = useKnowledgeStore((state) => state.lastRawResponse);
  const loadLyric = useLyricsCoverStore((state) => state.loadLyric);

  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  const isVisible = anchor !== null;
  const [activeTab, setActiveTab] = useState<"backstory" | "metaphors">("backstory");
  const [showDebug, setShowDebug] = useState(false);

  const currentKey = currentSong ? `${currentSong.artist}-${currentSong.title}`.toLowerCase() : "";
  const backstoryData = backstories[currentKey];
  const metaphorData = metaphors[currentKey] || [];
  const hasActiveData =
    activeTab === "backstory" ? Boolean(backstoryData?.content) : metaphorData.length > 0;

  // --- DERIVE LYRICS ---
  const lyricsText = useMemo(() => {
    if (!currentSong) return "";
    if (
      currentSong.lyrics &&
      typeof currentSong.lyrics === "string" &&
      currentSong.lyrics.length > 5
    ) {
      return currentSong.lyrics.slice(0, 1200);
    }
    const lyricData = loadLyric(currentSong.id);
    if (lyricData && lyricData.lines && lyricData.lines.length > 0) {
      return lyricData.lines
        .map((l) => l.text)
        .join("\n")
        .slice(0, 1200);
    }
    return "";
  }, [currentSong, loadLyric]);

  const handleFetch = useCallback(
    (force = false) => {
      if (currentSong) {
        if (activeTab === "backstory") {
          fetchBackstory(currentSong.title, currentSong.artist, force);
        } else {
          fetchMetaphors(currentSong.title, currentSong.artist, lyricsText, force);
        }
      }
    },
    [activeTab, currentSong, fetchBackstory, fetchMetaphors, lyricsText]
  );

  useEffect(() => {
    if (isVisible) {
      handleFetch();
    }
  }, [handleFetch, isVisible]);

  if (!currentSong) return null;

  const tabClass = (active: boolean) =>
    `rounded-control px-3 py-1.5 text-body transition-colors ${
      active ? "bg-white/15 text-fg" : "text-fg-tertiary hover:text-fg"
    }`;

  return (
    <>
      <button
        type="button"
        aria-label="歌曲故事"
        title="歌曲故事"
        aria-expanded={isVisible}
        onClick={(e) => {
          const button = e.currentTarget;
          setAnchor((prev) => (prev ? null : button));
        }}
        className={WIDGET_BUTTON_CLASS}
      >
        {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Brain className="w-5 h-5" />}
      </button>

      <WidgetPopover anchor={anchor} label="歌曲故事" width={340} height={380} onClose={close}>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-pressed={activeTab === "backstory"}
            onClick={() => setActiveTab("backstory")}
            className={tabClass(activeTab === "backstory")}
          >
            故事
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "metaphors"}
            onClick={() => setActiveTab("metaphors")}
            className={tabClass(activeTab === "metaphors")}
          >
            意象
          </button>
          <button
            type="button"
            aria-label="重新生成"
            title="重新生成"
            disabled={isLoading}
            onClick={() => handleFetch(true)}
            className="ml-auto rounded-control p-2 text-fg-tertiary hover:text-fg hover:bg-white/[0.06] disabled:opacity-35"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="关闭"
            title="关闭"
            onClick={close}
            className="rounded-control p-2 text-fg-tertiary hover:text-fg hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex min-h-[140px] flex-col justify-center py-4">
          {isLoading ? (
            <p className="text-center text-body text-fg-tertiary">正在生成…</p>
          ) : activeTab === "backstory" ? (
            <p
              className={
                backstoryData?.content
                  ? "text-subhead leading-relaxed text-fg"
                  : "text-center text-body text-fg-tertiary"
              }
            >
              {backstoryData?.content || "还没有这首歌的故事，需要先配置 AI 服务"}
            </p>
          ) : metaphorData.length > 0 ? (
            <ul className="space-y-3">
              {metaphorData.map((m, i) => (
                <li key={i}>
                  <p className="text-body font-semibold text-fg">{m.term}</p>
                  <p className="mt-0.5 text-body leading-relaxed text-fg-secondary">{m.meaning}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-center text-body text-fg-tertiary">
              {lyricsText.length === 0
                ? "这首歌没有歌词，无法分析意象"
                : "还没有意象分析，需要先配置 AI 服务"}
            </p>
          )}

          {!isLoading && !hasActiveData && lastRawResponse && (
            <button
              type="button"
              onClick={() => setShowDebug(!showDebug)}
              className="mx-auto mt-3 rounded-control px-3 py-1.5 text-caption text-fg-secondary hover:text-fg hover:bg-white/[0.06]"
            >
              {showDebug ? "收起 AI 原始响应" : "查看 AI 原始响应"}
            </button>
          )}
          {showDebug && !hasActiveData && lastRawResponse && (
            <pre className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap break-all rounded-card border border-line p-3 text-caption text-fg-tertiary">
              {lastRawResponse}
            </pre>
          )}
        </div>

        <p className="border-t border-line pt-3 text-caption text-fg-tertiary">
          内容由 AI 生成，仅供参考
        </p>
      </WidgetPopover>
    </>
  );
};
