"use client";

import React, { useMemo, useState } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import {
  ProgressLine,
  SideSheet,
  Word,
  formatArtist,
  sheetStyles,
} from "@/components/paper/SideSheet";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { ListeningClock, StatBars, StatColumns } from "@/components/stats/StatsVisuals";
import { useListeningJournalStore } from "@/store/listeningJournalStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { aggregateListeningStats } from "@/store/statsAchievements/statsHelpers";
import {
  buildDailyHistory,
  buildListeningStreak,
  buildOverviewMetrics,
  buildWeeklyMomentum,
  fillRecentDays,
} from "@/lib/stats/viewModels";
import {
  type Achievement,
  type ListeningStats,
  useStatsAchievementsStore,
} from "@/store/statsAchievementsStore";
import {
  getAchievementSpotlights,
  getListeningNextAction,
  getTopTimeWindow,
  summarizeListeningStats,
} from "@/utils/listeningInsights";

interface StatsAchievementsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const TABS = [
  ["overview", "总览"],
  ["insights", "细看"],
  ["achievements", "成就"],
  ["history", "每天"],
] as const;

const CATEGORIES: readonly (readonly [Achievement["category"], string])[] = [
  ["listening", "听歌"],
  ["exploration", "探索"],
  ["collection", "收藏"],
  ["milestone", "里程碑"],
  ["technical", "工具"],
  ["temporal", "时间"],
];

const TREND_NAMES = { rising: "比上周听得多", cooling: "比上周听得少", steady: "和上周差不多" };
const QUALITY_NAMES: Record<string, string> = {
  standard: "标准",
  lossless: "无损",
  "hi-res": "高解析",
  dsd: "DSD",
};
const TOOL_NAMES: Record<string, string> = {
  eq: "均衡器",
  dsd_conv: "DSD 转换",
  visualizer_config: "画面设置",
  save_preset: "存画面预设",
  ab_loop: "片段循环",
};
const MOOD_NAMES: Record<string, string> = {
  energetic: "有劲",
  calm: "平静",
  happy: "开心",
  melancholy: "忧伤",
};

const formatMinutes = (minutes: number) =>
  minutes >= 60 ? `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分钟` : `${minutes} 分钟`;
/** 2026-05-08 → 5/8 */
const shortDay = (date: string) => date.slice(5).split("-").map(Number).join("/");
const toItems = (counts: Record<string, number> | undefined, names: Record<string, string>) =>
  Object.entries(counts || {})
    .sort((a, b) => b[1] - a[1])
    .map(([key, value]) => ({ label: names[key] || key.toUpperCase(), value }));

export const StatsAchievementsPanel: React.FC<StatsAchievementsPanelProps> = ({
  isOpen,
  onClose,
}) => {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("overview");
  const stats = useStatsAchievementsStore((state) => state.listeningStats);
  const achievements = useStatsAchievementsStore((state) => state.achievements);
  const unlockAchievement = useStatsAchievementsStore((state) => state.unlockAchievement);

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="统计" width={680}>
      <div className="mt-4 shrink-0">
        <TextTabs label="看哪一页" value={tab} options={TABS} onChange={setTab} />
      </div>
      <div className={`${sheetStyles.body} mt-4 pb-8`}>
        {tab === "overview" && <Overview stats={stats} />}
        {tab === "insights" && <Insights stats={stats} />}
        {tab === "achievements" && (
          <Achievements achievements={achievements} onUnlock={unlockAchievement} />
        )}
        {tab === "history" && <History stats={stats} />}
      </div>
    </SideSheet>
  );
};

function Row({ label, note, value }: { label: string; note?: string; value: React.ReactNode }) {
  return (
    <div className={`${sheetStyles.row} shrink-0`}>
      <div className={sheetStyles.text}>
        <b className={sheetStyles.name}>{label}</b>
        {note && <span className={sheetStyles.note}>{note}</span>}
      </div>
      <span className="max-w-[55%] truncate text-right tabular-nums">{value}</span>
    </div>
  );
}

/** 歌手、专辑、最爱的歌：按听歌日志里每一次播放，对着曲库算。日志只留最近两周。 */
function useRecentPlays() {
  const eventsByDate = useListeningJournalStore((state) => state.eventsByDate);
  const songs = usePlaylistStore((state) => state.songs);
  return useMemo(() => {
    const byId = new Map(songs.map((song) => [song.id, song]));
    const played = Object.values(eventsByDate)
      .flat()
      .flatMap((event) => byId.get(event.songId) ?? []);
    return { ...aggregateListeningStats(played), totalPlayCount: played.length };
  }, [eventsByDate, songs]);
}

function Overview({ stats }: { stats: ListeningStats }) {
  const recent = useRecentPlays();
  const recentSummary = summarizeListeningStats({ ...stats, ...recent });
  const { explorationScore, replayScore } = recentSummary;
  const summary = { ...summarizeListeningStats(stats), explorationScore, replayScore };
  const window = getTopTimeWindow(stats.hourlyDistribution || {});
  const week = buildWeeklyMomentum({ dailyPlayData: fillRecentDays(stats.dailyPlayData, 7) });
  const streak = buildListeningStreak(stats);
  const hasTrend = (stats.dailyPlayData || []).length > 7;
  const hasRecent = recent.totalPlayCount > 0;

  return (
    <>
      <div className={sheetStyles.now}>
        <div className={sheetStyles.text}>
          <b className={sheetStyles.big}>放过 {stats.totalPlayCount || 0} 次</b>
          <span>一共听了 {formatMinutes(Math.round((stats.totalListenTime || 0) / 60))}</span>
        </div>
      </div>

      <h3 className={sheetStyles.group}>最近 7 天</h3>
      <p className="pb-3 text-soft">
        放了 {week.totalPlays} 次，听了 {formatMinutes(week.totalMinutes)}
      </p>
      <StatColumns
        items={week.days.map((day) => ({
          label: shortDay(day.date),
          value: day.playCount,
          title: `${day.date}，${day.playCount} 次，${day.listenMinutes} 分钟`,
        }))}
      />

      <h3 className={sheetStyles.group}>最近两周</h3>
      {hasRecent ? (
        <>
          <dl className="flex shrink-0 flex-wrap gap-x-14 gap-y-3 pb-4">
            {buildOverviewMetrics(recent)
              .filter((metric) => ["artists", "albums", "songs"].includes(metric.id))
              .map((metric) => (
                <div key={metric.id} className="flex flex-col-reverse">
                  <dt className="text-soft">{metric.label}</dt>
                  <dd className="text-display font-black tabular-nums">{metric.value}</dd>
                </div>
              ))}
          </dl>
          <Row
            label="放得最多的歌手"
            value={recent.favoriteArtist ? formatArtist(recent.favoriteArtist) : "还没有"}
          />
          <Row label="放得最多的歌" value={recent.favoriteSong || "还没有"} />
          <Row
            label="找新歌手"
            note={recentSummary.metrics[1]?.hint}
            value={`${explorationScore}%`}
          />
          <Row label="反复听" note={recentSummary.metrics[2]?.hint} value={`${replayScore}%`} />
          <Row label="接下来可以" value={getListeningNextAction(summary)} />
        </>
      ) : (
        <EmptyNote art="rings" title="这两周还没有记录" hint="放几首歌，这里就会算出来。" />
      )}

      <h3 className={sheetStyles.group}>习惯</h3>
      <Row
        label={streak.label}
        note={streak.lastActiveDate ? `最近一次是 ${streak.lastActiveDate}` : undefined}
        value={streak.bestDays > 0 && `最长 ${streak.bestDays} 天`}
      />
      <Row
        label="最常听的时候"
        value={window.count > 0 ? `${window.label}，${window.count} 次` : "还没有"}
      />
      <Row label="从头听到尾" value={`${summary.completionRate}%`} />
      {hasTrend && (
        <Row
          label={TREND_NAMES[summary.trend]}
          value={`每天 ${summary.trendDelta > 0 ? "+" : ""}${summary.trendDelta} 次`}
        />
      )}
    </>
  );
}

function Insights({ stats }: { stats: ListeningStats }) {
  const days = buildDailyHistory({
    dailyPlayData: fillRecentDays(stats.dailyPlayData, 30),
  }).reverse();
  return (
    <>
      <h3 className={sheetStyles.group}>一天里什么时候听</h3>
      <ListeningClock hourly={stats.hourlyDistribution || {}} />
      <h3 className={sheetStyles.group}>最近 30 天</h3>
      <StatColumns
        items={days.map((day) => ({
          label: shortDay(day.date),
          value: day.playCount,
          title: `${day.date}，${day.playCount} 次，${day.listenMinutes} 分钟`,
        }))}
      />
      <h3 className={sheetStyles.group}>流派</h3>
      <StatBars
        items={(stats.genreDistribution || []).map((item) => ({
          label: item.genre,
          value: item.count,
        }))}
      />
      <h3 className={sheetStyles.group}>音质</h3>
      <StatBars items={toItems(stats.audioQualityDistribution, QUALITY_NAMES)} />
      <h3 className={sheetStyles.group}>情绪</h3>
      <StatBars items={toItems(stats.moodDistribution, MOOD_NAMES)} />
      <h3 className={sheetStyles.group}>用过的工具</h3>
      <StatBars items={toItems(stats.proToolsUsage, TOOL_NAMES)} />
    </>
  );
}

function AchievementRow({ item, onUnlock }: { item: Achievement; onUnlock?: () => void }) {
  const percent = item.total > 0 ? (item.progress / item.total) * 100 : 0;
  return (
    <div className="shrink-0 border-t border-line py-3">
      <div className="flex items-baseline gap-4">
        <b className={`${sheetStyles.name} flex-1`}>{item.name}</b>
        <span className={item.unlocked ? "font-bold text-spot" : "tabular-nums text-soft"}>
          {item.unlocked ? "拿到了" : `${item.progress} / ${item.total}`}
        </span>
      </div>
      <span className={sheetStyles.note}>{item.description}</span>
      {!item.unlocked && item.progress > 0 && (
        <div aria-hidden="true" className="mt-2 h-1.5 bg-ink/15">
          <div className="h-full bg-spot" style={{ width: `${Math.min(100, percent)}%` }} />
        </div>
      )}
      {!item.unlocked && onUnlock && process.env.NODE_ENV === "development" && (
        <Word className="mt-2" onClick={onUnlock}>
          直接解锁（只在开发时有）
        </Word>
      )}
    </div>
  );
}

function Achievements({
  achievements,
  onUnlock,
}: {
  achievements: Achievement[];
  onUnlock: (id: string) => void;
}) {
  const [category, setCategory] = useState<Achievement["category"]>("listening");
  const { unlockedRecently, nearlyUnlocked, recommended } = getAchievementSpotlights(achievements);
  const unlockedCount = achievements.filter((item) => item.unlocked).length;
  const next = nearlyUnlocked.length > 0 ? nearlyUnlocked : recommended;

  return (
    <>
      <ProgressLine
        label={`拿到 ${unlockedCount} 个，共 ${achievements.length} 个`}
        percent={achievements.length > 0 ? (unlockedCount / achievements.length) * 100 : 0}
      />
      {unlockedRecently.length > 0 && (
        <>
          <h3 className={sheetStyles.group}>刚拿到的</h3>
          {unlockedRecently.map((item) => (
            <AchievementRow key={item.id} item={item} />
          ))}
        </>
      )}
      {next.length > 0 && (
        <>
          <h3 className={sheetStyles.group}>快拿到的</h3>
          {next.map((item) => (
            <AchievementRow key={item.id} item={item} />
          ))}
        </>
      )}
      <h3 className={sheetStyles.group}>全部</h3>
      <div className="shrink-0 pb-3">
        <TextTabs label="哪一类成就" value={category} options={CATEGORIES} onChange={setCategory} />
      </div>
      {achievements
        .filter((item) => item.category === category)
        .map((item) => (
          <AchievementRow key={item.id} item={item} onUnlock={() => onUnlock(item.id)} />
        ))}
    </>
  );
}

function History({ stats }: { stats: ListeningStats }) {
  const days = buildDailyHistory(stats);
  if (days.length === 0) {
    return <EmptyNote art="rings" title="还没有记录" hint="放一首歌，这里就会从那天记起。" />;
  }
  return (
    <>
      {days.map((day) => (
        <Row
          key={day.date}
          label={day.date}
          value={`${day.playCount} 次，${formatMinutes(day.listenMinutes)}`}
        />
      ))}
    </>
  );
}
