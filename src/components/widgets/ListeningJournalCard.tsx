"use client";

import React, { useMemo } from "react";
import { CalendarDays } from "lucide-react";
import { Button, Surface } from "@/components/ui/base";
import { useListeningJournalStore } from "@/store/listeningJournalStore";
import { usePanelStore } from "@/store/panelStore";

export function ListeningJournalCard() {
  const days = useListeningJournalStore((state) => state.days);
  const getWeek = useListeningJournalStore((state) => state.getWeek);
  const setSelectedDate = useListeningJournalStore((state) => state.setSelectedDate);
  const openPanel = usePanelStore((state) => state.openPanel);
  // days 不直接参与计算，但 getWeek 读的是 store，必须靠它触发重算
  const week = useMemo(() => {
    void days;
    return getWeek();
  }, [getWeek, days]);
  const totalMinutes = week.reduce((sum, day) => sum + day.totalMinutes, 0);
  const activeDays = week.filter((day) => day.totalMinutes > 0).length;

  const openDay = (date: string) => {
    setSelectedDate(date);
    openPanel("listeningJournal");
  };

  return (
    <Surface level="content" as="section" className="border border-line p-5 text-fg">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h3 className="text-subhead font-semibold text-fg">听歌日记</h3>
          <p className="mt-0.5 text-caption text-fg-tertiary">本地七天笔记、心情和听歌时长记录。</p>
        </div>
        <div className="shrink-0 rounded-control border border-line bg-surface-base px-2.5 py-1 text-caption tabular-nums text-fg-secondary">
          {activeDays}/7 天活跃
        </div>
      </div>

      <div
        className="mb-4 grid grid-cols-7 gap-2"
        role="list"
        aria-label="Seven-day listening journal"
      >
        {week.map((day) => {
          const intensity = Math.min(1, day.totalMinutes / 120);
          return (
            <button
              key={day.date}
              type="button"
              onClick={() => openDay(day.date)}
              className="group flex min-h-20 flex-col items-center justify-between rounded-card border border-line bg-surface-base p-2 text-center transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60"
              aria-label={`${day.date}: ${day.totalMinutes} minutes${day.dominantMood ? `, ${day.dominantMood}` : ""}`}
            >
              <span className="text-caption tabular-nums text-fg-tertiary">
                {day.date.slice(5)}
              </span>
              <span
                className="flex h-8 w-8 items-center justify-center rounded-full text-caption font-semibold tabular-nums text-fg"
                style={{ backgroundColor: `rgba(255, 255, 255, ${0.06 + intensity * 0.2})` }}
              >
                {day.totalMinutes}
              </span>
              <span className="max-w-full truncate text-caption text-fg-tertiary">
                {day.dominantMood || "笔记"}
              </span>
            </button>
          );
        })}
      </div>

      <Button
        variant="secondary"
        size="md"
        onClick={() => openDay(week[week.length - 1]?.date)}
        icon={<CalendarDays className="h-4 w-4" />}
        className="w-full"
      >
        打开今日日记 - {totalMinutes} 本周分钟
      </Button>
    </Surface>
  );
}
