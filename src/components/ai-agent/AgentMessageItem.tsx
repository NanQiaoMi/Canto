"use client";

import React from "react";
import { Word } from "@/components/paper/SideSheet";
import { visualPack } from "@/lib/visualization/visualPack";
import { usePanelStore } from "@/store/panelStore";
import type { AgentMessage, SongResult } from "@/types/aiAgent";
import type { Song } from "@/types/song";
import { AIMarkdownRenderer } from "./AIMarkdownRenderer";
import { CuratorWelcomeHeroCard } from "./CuratorWelcomeHeroCard";
import { SongResultCard } from "./SongResultCard";

export interface AgentMessageItemProps {
  message: AgentMessage;
  onPlaySong: (song: Song) => void;
  onDownloadSong: (song: Song) => Promise<void>;
  onPlayAll: (results: SongResult[]) => void;
  onAddAllToQueue: (results: SongResult[]) => void;
  onOpenAISettings: () => void;
  onCopyText: (id: string, text: string) => void;
  onSendPrompt?: (text: string) => void;
  isCopied?: boolean;
}

type ResultsProps = Pick<
  AgentMessageItemProps,
  "onPlaySong" | "onDownloadSong" | "onPlayAll" | "onAddAllToQueue"
> & { results: SongResult[] };

function Results({
  results,
  onPlaySong,
  onDownloadSong,
  onPlayAll,
  onAddAllToQueue,
}: ResultsProps) {
  return (
    <section aria-label="找到的歌" className="shrink-0 py-2">
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 pb-3">
        <span className="flex-1 whitespace-nowrap text-soft">{results.length} 首</span>
        <Word onClick={() => onPlayAll(results)}>全部播放</Word>
        <Word onClick={() => onAddAllToQueue(results)}>全部加到「接着放」</Word>
      </div>
      {results.map((result) => (
        <SongResultCard
          key={result.song.id}
          result={result}
          onPlay={onPlaySong}
          onDownload={onDownloadSong}
        />
      ))}
    </section>
  );
}

/** 换画面要先有可视化；已经添加了就不再显示 */
function AddVisualsWord() {
  const hasVisuals = visualPack.use();
  const openPanel = usePanelStore((state) => state.openPanel);
  if (hasVisuals) return null;
  return (
    <div className="mt-2">
      <Word onClick={() => openPanel("extensions")}>去添加可视化</Word>
    </div>
  );
}

/** 一条消息：你说的在右边垫一块纸，AI 说的直接写在左边 */
export const AgentMessageItem: React.FC<AgentMessageItemProps> = React.memo(
  ({ message, onOpenAISettings, onCopyText, onSendPrompt, isCopied = false, ...actions }) => {
    const results = message.songResults?.length ? message.songResults : null;
    const copy = (
      <Word className="text-body" onClick={() => onCopyText(message.id, message.content)}>
        {isCopied ? "已复制" : "复制"}
      </Word>
    );

    if (message.role === "tool") {
      return results && <Results results={results} {...actions} />;
    }

    if (message.role === "user") {
      return (
        <div className="flex shrink-0 flex-col items-end gap-1 py-3 pl-12">
          <p className="max-w-full select-text whitespace-pre-wrap break-words bg-paper px-4 py-3 text-subhead">
            {message.content}
          </p>
          {copy}
        </div>
      );
    }

    if (message.id === "greeting") {
      return <CuratorWelcomeHeroCard onSendPrompt={onSendPrompt || (() => {})} />;
    }

    const isError = message.status === "error";
    const hasContent = Boolean(message.content?.trim());
    if (!hasContent && !results) return null;

    return (
      <div className="shrink-0 py-3">
        {hasContent && (
          <div className={isError ? "border-l-4 border-danger pl-4" : ""}>
            <AIMarkdownRenderer content={message.content} className="select-text" />
            <div className="mt-2">
              {isError ? (
                <Word onClick={onOpenAISettings}>打开 AI 设置，检查密钥或换一个模型</Word>
              ) : (
                copy
              )}
            </div>
          </div>
        )}
        {message.needsVisualPack && <AddVisualsWord />}
        {results && <Results results={results} {...actions} />}
      </div>
    );
  },
  (prev, next) =>
    prev.message.id === next.message.id &&
    prev.message.content === next.message.content &&
    prev.message.status === next.message.status &&
    prev.message.songResults?.length === next.message.songResults?.length &&
    prev.isCopied === next.isCopied
);

AgentMessageItem.displayName = "AgentMessageItem";
