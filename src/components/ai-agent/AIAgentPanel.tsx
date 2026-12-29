"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Waiting } from "@/components/paper/Waiting";
import { SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import { useAIAgentStore } from "@/store/useAIAgentStore";
import { useAIStore } from "@/store/aiStore";
import { usePanelStore } from "@/store/panelStore";
import { useUIStore } from "@/store/uiStore";
import { useAudioStore } from "@/store/audioStore";
import { useQueueStore } from "@/store/queueStore";
import { SongResult } from "@/types/aiAgent";
import { ToolCallIndicator } from "./ToolCallIndicator";
import { AIAgentInputBox } from "./AIAgentInputBox";
import { AgentMessageItem } from "./AgentMessageItem";
import { AIAgentSessionDrawer } from "./AIAgentSessionDrawer";

export interface AIAgentPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AIAgentPanel: React.FC<AIAgentPanelProps> = ({ isOpen, onClose }) => {
  const sessions = useAIAgentStore((state) => state.sessions);
  const currentSessionId = useAIAgentStore((state) => state.currentSessionId);
  const isSessionDrawerOpen = useAIAgentStore((state) => state.isSessionDrawerOpen);
  const isSessionLoading = useAIAgentStore((state) => state.isSessionLoading);
  const openSessionDrawer = useAIAgentStore((state) => state.openSessionDrawer);
  const closeSessionDrawer = useAIAgentStore((state) => state.closeSessionDrawer);
  const createNewSession = useAIAgentStore((state) => state.createNewSession);

  const messages = useAIAgentStore((state) => state.messages);
  // 只有开场白时停在顶上，聊起来才贴底
  const hasMessages = messages.some((msg) => msg.role === "user");
  const isProcessing = useAIAgentStore((state) => state.isProcessing);
  const currentToolName = useAIAgentStore((state) => state.currentToolName);
  const sendMessage = useAIAgentStore((state) => state.sendMessage);
  const clearMessages = useAIAgentStore((state) => state.clearMessages);
  const abortCurrentRequest = useAIAgentStore((state) => state.abortCurrentRequest);
  const playSongFromAgent = useAIAgentStore((state) => state.playSongFromAgent);
  const downloadSongFromAgent = useAIAgentStore((state) => state.downloadSongFromAgent);

  const configs = useAIStore((state) => state.configs);
  const activeConfigId = useAIStore((state) => state.activeConfigId);
  const isEnabled = useAIStore((state) => state.isEnabled);
  const openPanel = usePanelStore((state) => state.openPanel);
  const showToast = useUIStore((state) => state.showToast);
  const playQueue = useAudioStore((state) => state.playQueue);
  const addToQueue = useQueueStore((state) => state.addToQueue);

  const activeConfig =
    configs.find((c) => c.id === activeConfigId) || (configs.length > 0 ? configs[0] : null);
  const isConfigured = !!activeConfig?.apiKey?.trim() && isEnabled;
  const currentSession = sessions.find((s) => s.id === currentSessionId);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isUserScrolledUpRef = useRef(false);

  // 检测用户是否处于底部附近 (阈值 80px)
  const handleScroll = useCallback(() => {
    if (!scrollContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    const distanceToBottom = scrollHeight - scrollTop - clientHeight;
    isUserScrolledUpRef.current = distanceToBottom > 80;
  }, []);

  // 智能无抖动贴底滚动
  const scrollToBottom = useCallback((force = false) => {
    if (!scrollContainerRef.current) return;
    if (!force && isUserScrolledUpRef.current) return;

    if (typeof requestAnimationFrame !== "undefined") {
      requestAnimationFrame(() => {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
        }
      });
    } else {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      isUserScrolledUpRef.current = false;
      if (hasMessages) scrollToBottom(true);
    }
  }, [isOpen, hasMessages, scrollToBottom]);

  useEffect(() => {
    if (hasMessages) scrollToBottom(false);
  }, [messages, hasMessages, isProcessing, currentToolName, scrollToBottom]);

  const handleOpenAISettings = useCallback(() => {
    onClose();
    openPanel("aiSettings");
  }, [onClose, openPanel]);

  const handleCopyMessage = useCallback(
    (id: string, text: string) => {
      navigator.clipboard.writeText(text);
      setCopiedId(id);
      showToast("已复制", "success");
      setTimeout(() => setCopiedId(null), 2000);
    },
    [showToast]
  );

  const handlePlayAllResults = useCallback(
    (songResults: SongResult[]) => {
      const songs = songResults.map((sr) => sr.song).filter(Boolean);
      if (songs.length === 0) return;
      playQueue(songs, 0);
      showToast(`正在播放这 ${songs.length} 首`, "success");
    },
    [playQueue, showToast]
  );

  const handleAddAllToQueue = useCallback(
    (songResults: SongResult[]) => {
      const songs = songResults.map((sr) => sr.song).filter(Boolean);
      if (songs.length === 0) return;
      songs.forEach((s) => addToQueue(s));
      showToast(`${songs.length} 首已加到「接着放」`, "success");
    },
    [addToQueue, showToast]
  );

  const handleSend = useCallback(
    (text: string) => {
      isUserScrolledUpRef.current = false;
      sendMessage(text);
      scrollToBottom(true);
    },
    [sendMessage, scrollToBottom]
  );

  if (isSessionDrawerOpen) {
    return (
      <SideSheet
        isOpen={isOpen}
        onClose={closeSessionDrawer}
        title="聊过的"
        testId="ai-agent-panel"
        actions={
          <Word
            onClick={() => {
              createNewSession();
              closeSessionDrawer();
            }}
          >
            新对话
          </Word>
        }
      >
        <AIAgentSessionDrawer onClose={closeSessionDrawer} />
      </SideSheet>
    );
  }

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="AI 找歌"
      testId="ai-agent-panel"
      actions={
        <>
          <Word onClick={openSessionDrawer}>聊过的</Word>
          <Word onClick={() => createNewSession()}>新对话</Word>
          <Word onClick={clearMessages}>清空</Word>
        </>
      }
    >
      {isConfigured ? (
        <div className={`${sheetStyles.sub} mb-4`}>
          <span className="min-w-0 truncate">{currentSession?.title || "新对话"}</span>
          <span className="min-w-0 truncate">{activeConfig?.model || activeConfig?.name}</span>
        </div>
      ) : (
        <div className={`${sheetStyles.notice} my-4`}>
          <p>
            {isEnabled
              ? "还没有填 AI 的密钥，填好一个就能用。"
              : "AI 功能现在是关着的，打开后才能用。"}
          </p>
          <Word onClick={handleOpenAISettings}>打开 AI 设置</Word>
        </div>
      )}

      <div ref={scrollContainerRef} onScroll={handleScroll} className={sheetStyles.body}>
        {isSessionLoading ? (
          <Waiting className="py-6 text-soft">正在打开这段对话</Waiting>
        ) : (
          messages.map((msg) => (
            <AgentMessageItem
              key={msg.id}
              message={msg}
              onPlaySong={playSongFromAgent}
              onDownloadSong={downloadSongFromAgent}
              onPlayAll={handlePlayAllResults}
              onAddAllToQueue={handleAddAllToQueue}
              onOpenAISettings={handleOpenAISettings}
              onCopyText={handleCopyMessage}
              onSendPrompt={handleSend}
              isCopied={copiedId === msg.id}
            />
          ))
        )}
        {isProcessing && <ToolCallIndicator toolName={currentToolName} />}
      </div>

      <AIAgentInputBox
        isProcessing={isProcessing}
        onSend={handleSend}
        onAbort={abortCurrentRequest}
        disabled={!isConfigured}
        showPrompts={hasMessages}
      />
    </SideSheet>
  );
};

AIAgentPanel.displayName = "AIAgentPanel";
