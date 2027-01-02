import { readStreak } from "@/lib/stats/listeningStreak";
import type { ListeningStats } from "@/store/statsAchievementsStore";

export type MetricTone = "amber" | "emerald" | "violet" | "blue" | "pink" | "indigo";

export interface MetricCardModel {
  id: string;
  label: string;
  value: string;
  tone: MetricTone;
}

export interface DailyHistoryRow {
  date: string;
  playCount: number;
  listenMinutes: number;
}

export interface WeeklyMomentumDay {
  date: string;
  playCount: number;
  listenMinutes: number;
  heightPercent: number;
}

export interface WeeklyMomentumModel {
  days: WeeklyMomentumDay[];
  totalPlays: number;
  totalMinutes: number;
  peakPlays: number;
}

export interface ListeningStreakModel {
  currentDays: number;
  bestDays: number;
  lastActiveDate: string | null;
  label: string;
}

export function buildOverviewMetrics(stats: Partial<ListeningStats>): MetricCardModel[] {
  return [
    {
      id: "plays",
      label: "放过",
      value: String(stats.totalPlayCount || 0),
      tone: "amber",
    },
    {
      id: "time",
      label: "听了",
      value: `${Math.floor((stats.totalListenTime || 0) / 3600)}h`,
      tone: "emerald",
    },
    {
      id: "artists",
      label: "歌手",
      value: String(stats.uniqueArtists || 0),
      tone: "violet",
    },
    {
      id: "albums",
      label: "专辑",
      value: String(stats.uniqueAlbums || 0),
      tone: "blue",
    },
    {
      id: "songs",
      label: "歌曲",
      value: String(stats.uniqueSongs || 0),
      tone: "pink",
    },
    {
      id: "completion",
      label: "听完的",
      value: `${completionRate(stats)}%`,
      tone: "indigo",
    },
  ];
}

export function buildDailyHistory(stats: Partial<ListeningStats>): DailyHistoryRow[] {
  return [...(stats.dailyPlayData || [])]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 30)
    .map((row) => ({
      date: row.date,
      playCount: row.playCount || 0,
      listenMinutes: Math.round((row.listenTime || 0) / 60),
    }));
}

/** 本地时间的那一天：2026-05-08 */
export const localDay = (day: Date): string =>
  [day.getFullYear(), day.getMonth() + 1, day.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");

/** 截到今天的连续 count 天，没听歌的那天补 0，这样「最近 7 天」真的是 7 天 */
export function fillRecentDays(
  rows: ListeningStats["dailyPlayData"] | undefined,
  count: number
): ListeningStats["dailyPlayData"] {
  const byDate = new Map((rows || []).map((row) => [row.date, row]));
  return Array.from({ length: count }, (_, index) => {
    const day = new Date();
    day.setDate(day.getDate() - (count - 1 - index));
    const date = localDay(day);
    return byDate.get(date) || { date, playCount: 0, listenTime: 0 };
  });
}

export function buildWeeklyMomentum(stats: Partial<ListeningStats>): WeeklyMomentumModel {
  const days = [...(stats.dailyPlayData || [])]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-7)
    .map((row) => ({
      date: row.date,
      playCount: row.playCount || 0,
      listenMinutes: Math.round((row.listenTime || 0) / 60),
      heightPercent: 0,
    }));
  const peakPlays = Math.max(...days.map((day) => day.playCount), 0);
  const hydratedDays = days.map((day) => ({
    ...day,
    heightPercent: peakPlays > 0 ? Math.round((day.playCount / peakPlays) * 100) : 0,
  }));

  return {
    days: hydratedDays,
    totalPlays: hydratedDays.reduce((sum, day) => sum + day.playCount, 0),
    totalMinutes: hydratedDays.reduce((sum, day) => sum + day.listenMinutes, 0),
    peakPlays,
  };
}

export function buildListeningStreak(stats: Partial<ListeningStats>): ListeningStreakModel {
  const streak = readStreak(stats);
  return {
    currentDays: streak?.current ?? 0,
    bestDays: streak?.best ?? 0,
    lastActiveDate: streak?.lastDate ?? null,
    label: streak ? `连着 ${streak.current} 天` : "还没有连着听",
  };
}

function completionRate(stats: Partial<ListeningStats>): number {
  const completed = stats.completedSongsCount || 0;
  const skipped = stats.skippedSongsCount || 0;
  const total = completed + skipped;
  if (total === 0) return 0;
  return Math.round((completed / total) * 100);
}
