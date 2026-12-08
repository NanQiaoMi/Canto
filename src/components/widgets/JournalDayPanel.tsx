"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Clock, Music2, Smile, X } from "lucide-react";
import { Button, Surface } from "@/components/ui/base";
import { buildJournalSongRows } from "@/lib/journal/listeningJournal";
import { usePlaylistStore } from "@/store/playlistStore";
import { useListeningJournalStore } from "@/store/listeningJournalStore";

interface JournalDayPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export function JournalDayPanel({ isOpen, onClose }: JournalDayPanelProps) {
  const selectedDate = useListeningJournalStore((state) => state.selectedDate);
  const days = useListeningJournalStore((state) => state.days);
  const eventsByDate = useListeningJournalStore((state) => state.eventsByDate);
  const appendNote = useListeningJournalStore((state) => state.appendNote);
  const songs = usePlaylistStore((state) => state.songs);
  const [statusMessage, setStatusMessage] = useState("按回车或点击其他区域保存笔记。");
  const dayEvents = eventsByDate[selectedDate];
  const day = days[selectedDate] || {
    date: selectedDate,
    totalMinutes: 0,
    topSongIds: [],
    dominantMood: null,
  };
  const topSongs = useMemo(
    () => buildJournalSongRows(day.topSongIds.slice(0, 5), songs, dayEvents || []),
    [day.topSongIds, songs, dayEvents]
  );

  const saveNote = (value: string) => {
    appendNote(selectedDate, value.trim());
    setStatusMessage(`Saved note for ${selectedDate}`);
  };

  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-xl"
      >
        <Surface
          level="float"
          role="dialog"
          aria-modal="true"
          aria-label="日记详情"
          className="overflow-hidden text-fg"
        >
          <header className="flex items-center justify-between border-b border-line px-6 py-5">
            <div>
              <h2 className="text-title font-semibold text-fg">日记详情</h2>
              <p className="mt-0.5 text-caption tabular-nums text-fg-tertiary">{selectedDate}</p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              aria-label="关闭日记详情"
              icon={<X className="h-4 w-4" />}
              className="h-8 w-8 px-0"
            />
          </header>

          <main className="space-y-4 p-6">
            <div className="grid grid-cols-3 gap-3">
              <Metric
                icon={<Clock className="h-4 w-4" aria-hidden="true" />}
                label="分钟"
                value={String(day.totalMinutes)}
              />
              <Metric
                icon={<Music2 className="h-4 w-4" aria-hidden="true" />}
                label="热门歌曲"
                value={String(topSongs.length)}
              />
              <Metric
                icon={<Smile className="h-4 w-4" aria-hidden="true" />}
                label="心情"
                value={day.dominantMood || "无"}
              />
            </div>

            <Surface level="content" as="section" className="border border-line p-4">
              <h3 className="mb-3 text-subhead font-medium text-fg">热门歌曲</h3>
              {topSongs.length === 0 ? (
                <p className="text-body text-fg-tertiary">今日暂无听歌记录。</p>
              ) : (
                <div className="space-y-2">
                  {topSongs.map((song, index) => (
                    <div
                      key={song.id}
                      className="flex items-center gap-3 rounded-control border border-line bg-surface-base px-3 py-2"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-control border border-line bg-surface-content text-caption tabular-nums text-fg-secondary">
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body font-medium text-fg">
                          {song.title}
                        </span>
                        <span className="block truncate text-caption text-fg-tertiary">
                          {song.artist}
                          {song.album ? ` - ${song.album}` : ""}
                        </span>
                      </span>
                      {song.missing && (
                        <span className="shrink-0 rounded-control border border-line bg-surface-content px-2 py-0.5 text-caption text-fg-tertiary">
                          Missing
                        </span>
                      )}
                      <span className="shrink-0 text-right text-caption tabular-nums text-fg-secondary">
                        <span className="block">{song.playCount} 次</span>
                        <span className="block text-fg-tertiary">{song.totalMinutes} 分钟</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Surface>

            <Surface level="content" className="border border-line p-4">
              <label className="block">
                <span className="mb-2 block text-subhead font-medium text-fg">一句话笔记</span>
                <input
                  key={selectedDate}
                  defaultValue={day.note || ""}
                  onBlur={(event) => saveNote(event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      saveNote(event.currentTarget.value);
                    }
                  }}
                  maxLength={120}
                  placeholder="这一天的听歌感受如何？"
                  className="h-9 w-full rounded-control border border-line bg-surface-base px-3 text-body text-fg outline-none transition-colors placeholder:text-fg-tertiary focus:border-emphasis/60"
                />
                <span
                  role="status"
                  aria-live="polite"
                  className="mt-2 block text-caption text-fg-secondary"
                >
                  {statusMessage}
                </span>
              </label>
            </Surface>
          </main>
        </Surface>
      </motion.div>
    </motion.div>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <Surface level="content" className="border border-line p-3">
      <div className="mb-1.5 flex items-center gap-1.5 text-caption text-fg-tertiary">
        {icon}
        {label}
      </div>
      <div className="truncate text-title font-semibold tabular-nums text-fg">{value}</div>
    </Surface>
  );
}
