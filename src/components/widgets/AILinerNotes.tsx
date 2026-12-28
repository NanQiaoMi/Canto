"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useLinerNotesStore } from "@/store/linerNotesStore";
import { usePlayerStore } from "@/store/playerStore";
import { useEmotionStore } from "@/store/emotionStore";
import { useAIAgentStore } from "@/store/useAIAgentStore";
import { usePanelStore } from "@/store/panelStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { hasOpenPanel } from "@/lib/panels/panelExclusivity";

export const AILinerNotes: React.FC = () => {
  const currentSong = usePlayerStore((state) => state.currentSong);
  const getNotes = useLinerNotesStore((state) => state.getNotes);
  const points = useEmotionStore((state) => state.points);
  const openAIChat = useAIAgentStore((state) => state.openPanel);
  const sendAIMessage = useAIAgentStore((state) => state.sendMessage);

  // 只在首页且没有面板时显示，避免压住播放页控制和面板内容
  const isHomeView = useUiShellStore((state) => state.currentView === "home");
  const isPanelOpen = usePanelStore((state) => hasOpenPanel(state.panels));

  const [displayNote, setDisplayNote] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // 挂载标记 / 挂载后拉取当前曲目的 AI 笔记
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  const fetchNotesForCurrentSong = useCallback(
    async (force = false) => {
      if (!currentSong) return;

      const emotionPoint = points.find((p) => p.id === currentSong.id);
      try {
        const result = await getNotes(
          currentSong.artist,
          currentSong.title,
          currentSong.lyrics,
          emotionPoint ? { x: emotionPoint.x, y: emotionPoint.y } : undefined,
          force
        );
        if (result) {
          setDisplayNote(result);
        }
      } catch (err) {
        console.warn("[AILinerNotes] fetch failed:", err);
      }
    },
    [currentSong, points, getNotes]
  );

  useEffect(() => {
    if (!mounted) return;

    if (currentSong?.id) {
      // 挂载标记 / 挂载后拉取当前曲目的 AI 笔记
      // eslint-disable-next-line react-hooks/set-state-in-effect
      fetchNotesForCurrentSong(false);
    } else {
      setDisplayNote(null);
    }
  }, [mounted, currentSong?.id, currentSong?.artist, currentSong?.title, fetchNotesForCurrentSong]);

  const handleOpenAIChat = () => {
    if (!currentSong) return;
    const prompt = displayNote
      ? `请深度解析《${currentSong.title}》（${currentSong.artist}）这首歌曲的情感内涵与这句通感评语：“${displayNote}”`
      : `请帮我深度解析《${currentSong.title}》（${currentSong.artist}）这首歌的创作背景与情感表达。`;
    openAIChat();
    sendAIMessage(prompt);
  };

  // 没有真正生成出评语时什么都不显示，不用占位句充数
  if (!mounted || !currentSong || !isHomeView || isPanelOpen || !displayNote) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={handleOpenAIChat}
      title="点击唤起 AI 智能体深入探讨这首歌"
      className="paper fixed bottom-[104px] left-[6vw] z-30 hidden max-w-[34vw] select-none border-l-4 border-spot pl-3 text-left text-body text-soft hover:text-ink lg:block"
    >
      <span className="line-clamp-2">“{displayNote}”</span>
    </button>
  );
};
