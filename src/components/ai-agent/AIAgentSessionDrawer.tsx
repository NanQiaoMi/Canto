"use client";

import React, { useMemo, useState } from "react";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { SongRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import { useAIAgentStore } from "@/store/useAIAgentStore";

function formatRelativeTime(timestamp: number): string {
  if (!timestamp) return "刚刚";
  const minutes = Math.floor((Date.now() - timestamp) / 60000);
  if (minutes < 1) return "刚刚";
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} 天前`;
  const date = new Date(timestamp);
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
}

/** 聊过的：换掉整张纸的内容，选一段就回到对话 */
/** 以前存下的开场白里还是旧名字，不拿出来 */
const noteOf = ({ lastSnippet, messageCount }: { lastSnippet?: string; messageCount: number }) =>
  lastSnippet?.startsWith("你好！我是 MIMI")
    ? "还没开始聊"
    : lastSnippet || `${messageCount} 条消息`;

export const AIAgentSessionDrawer: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const sessions = useAIAgentStore((state) => state.sessions);
  const currentSessionId = useAIAgentStore((state) => state.currentSessionId);
  const switchSession = useAIAgentStore((state) => state.switchSession);
  const deleteSession = useAIAgentStore((state) => state.deleteSession);
  const clearAllSessions = useAIAgentStore((state) => state.clearAllSessions);
  const renameSession = useAIAgentStore((state) => state.renameSession);

  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [isConfirmingClear, setIsConfirmingClear] = useState(false);

  const shown = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) return sessions;
    return sessions.filter(
      (session) =>
        session.title.toLowerCase().includes(text) ||
        session.lastSnippet?.toLowerCase().includes(text)
    );
  }, [sessions, query]);

  const saveTitle = (event: React.FormEvent) => {
    event.preventDefault();
    if (editingId && editingTitle.trim()) renameSession(editingId, editingTitle.trim());
    setEditingId(null);
  };

  return (
    <>
      <input
        type="search"
        aria-label="找一段对话"
        placeholder="找一段对话"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className={`${sheetStyles.field} my-4 shrink-0`}
      />
      <div className={sheetStyles.body}>
        {shown.map((session) =>
          session.id === editingId ? (
            <form key={session.id} onSubmit={saveTitle} className={sheetStyles.row}>
              <input
                autoFocus
                aria-label="对话的名字"
                value={editingTitle}
                onChange={(event) => setEditingTitle(event.target.value)}
                className={sheetStyles.field}
              />
              <button type="submit" className={sheetStyles.word}>
                保存
              </button>
              <Word onClick={() => setEditingId(null)}>取消</Word>
            </form>
          ) : (
            <SongRow
              key={session.id}
              noCover
              title={session.title}
              note={noteOf(session)}
              current={session.id === currentSessionId}
              meta={formatRelativeTime(session.updatedAt)}
              onClick={() => {
                if (editingId) return;
                switchSession(session.id);
                onClose();
              }}
              tools={
                <>
                  <Word
                    onClick={() => {
                      setEditingId(session.id);
                      setEditingTitle(session.title);
                    }}
                  >
                    改名
                  </Word>
                  <Word onClick={() => void deleteSession(session.id)}>删除</Word>
                </>
              }
            />
          )
        )}
        {shown.length === 0 && (
          <EmptyNote
            art={sessions.length === 0 ? "rings" : "lens"}
            title={sessions.length === 0 ? "还没有聊过" : "没有找到这样的对话"}
            hint={
              sessions.length === 0
                ? "说一句想听什么，这次对话就会留在这里。"
                : "换个词试试，找的是对话的名字。"
            }
          />
        )}
      </div>
      {sessions.length > 0 && (
        <div className={sheetStyles.foot}>
          {isConfirmingClear ? (
            <>
              <span>全部删掉以后找不回来。</span>
              <div className={sheetStyles.acts}>
                <Word onClick={() => setIsConfirmingClear(false)}>不删了</Word>
                <Word
                  className="text-danger"
                  onClick={async () => {
                    await clearAllSessions();
                    onClose();
                  }}
                >
                  全部删掉
                </Word>
              </div>
            </>
          ) : (
            <>
              <span className="text-soft">{sessions.length} 段对话，存在这台设备上</span>
              <Word onClick={() => setIsConfirmingClear(true)}>全部删掉</Word>
            </>
          )}
        </div>
      )}
    </>
  );
};
