"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Disc,
  Sparkles,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import { Button, Surface } from "@/components/ui/base";
import {
  type Achievement,
  type ListeningStats,
  useStatsAchievementsStore,
} from "@/store/statsAchievementsStore";
import {
  ActivityTrend,
  AudioQualityGauge,
  ListeningClock,
  ListeningHeatmap,
  MoodFlow,
  MusicalDNARadar,
  ProToolMasteryRadar,
} from "@/components/stats/StatsVisuals";
import {
  getAchievementSpotlights,
  getListeningNextAction,
  getTopTimeWindow,
  summarizeListeningStats,
} from "@/utils/listeningInsights";
import {
  buildDailyHistory,
  buildListeningStreak,
  buildOverviewMetrics,
  buildWeeklyMomentum,
  type MetricCardModel,
  type WeeklyMomentumDay,
} from "@/lib/stats/viewModels";

interface StatsAchievementsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const TAB_ITEMS = [
  { id: "overview", name: "概览", icon: BarChart3 },
  { id: "insights", name: "洞察", icon: Sparkles },
  { id: "achievements", name: "成就", icon: Trophy },
  { id: "history", name: "历史", icon: Calendar },
] as const;

type TabId = (typeof TAB_ITEMS)[number]["id"];

const metricIcons: Record<string, React.ReactNode> = {
  plays: <Activity className="h-4 w-4 text-info" aria-hidden="true" />,
  time: <Clock className="h-4 w-4 text-warning" aria-hidden="true" />,
  artists: <Zap className="h-4 w-4 text-success" aria-hidden="true" />,
  albums: <Disc className="h-4 w-4 text-info" aria-hidden="true" />,
  songs: <BarChart3 className="h-4 w-4 text-success" aria-hidden="true" />,
  completion: <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />,
};

const metricAccentBg: Record<string, string> = {
  plays: "border-sky-400/20 bg-sky-500/12",
  time: "border-amber-400/20 bg-amber-500/12",
  artists: "border-emerald-400/20 bg-emerald-500/12",
  albums: "border-sky-400/20 bg-sky-500/12",
  songs: "border-emerald-400/20 bg-emerald-500/12",
  completion: "border-emerald-400/20 bg-emerald-500/12",
};

const categoryLabels: Record<Achievement["category"], string> = {
  listening: "听歌",
  exploration: "探索",
  collection: "收藏",
  milestone: "里程碑",
  technical: "工具",
  temporal: "时间",
};

export const StatsAchievementsPanel: React.FC<StatsAchievementsPanelProps> = ({
  isOpen,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const listeningStats = useStatsAchievementsStore((state) => state.listeningStats);
  const achievements = useStatsAchievementsStore((state) => state.achievements);
  const unlockAchievement = useStatsAchievementsStore((state) => state.unlockAchievement);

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
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.96, opacity: 0 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        onClick={(event) => event.stopPropagation()}
        className="relative flex max-h-[88vh] w-full max-w-5xl flex-col"
      >
        <Surface
          level="float"
          role="dialog"
          aria-modal="true"
          aria-label="统计与成就"
          className="flex max-h-[88vh] flex-col overflow-hidden text-fg"
        >
          <div className="flex items-center justify-between border-b border-line bg-gradient-to-b from-white/[0.04] to-transparent px-6 py-5 backdrop-blur-glass">
            <div>
              <h2 className="text-title font-semibold text-fg">统计与成就</h2>
              <p className="mt-0.5 text-caption text-fg-tertiary">
                听歌概览、洞察、进度和每日历史。
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              aria-label="关闭统计与成就"
              icon={<X className="h-4 w-4" />}
              className="h-8 w-8 px-0"
            />
          </div>

          <div className="flex border-b border-line">
            {TAB_ITEMS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-1 items-center justify-center gap-2 border-b-2 px-4 py-3.5 text-body transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emphasis/60 ${
                    isActive
                      ? "border-emphasis bg-white/[0.04] font-semibold text-fg"
                      : "border-transparent text-fg-secondary hover:bg-white/[0.02] hover:text-fg"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {tab.name}
                </button>
              );
            })}
          </div>

          <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-6">
            {activeTab === "overview" && <OverviewTab stats={listeningStats} />}
            {activeTab === "insights" && <InsightsTab stats={listeningStats} />}
            {activeTab === "achievements" && (
              <AchievementsTab
                achievements={achievements}
                onUnlockAchievement={unlockAchievement}
              />
            )}
            {activeTab === "history" && <DailyHistoryTab stats={listeningStats} />}
          </div>
        </Surface>
      </motion.div>
    </motion.div>
  );
};

function OverviewTab({ stats }: { stats: ListeningStats }) {
  const summary = summarizeListeningStats(stats);
  const topWindow = getTopTimeWindow(stats.hourlyDistribution || {});
  const nextAction = getListeningNextAction(summary);
  const metrics = buildOverviewMetrics(stats);
  const weeklyMomentum = buildWeeklyMomentum(stats);
  const streak = buildListeningStreak(stats);

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-subhead font-semibold text-fg">核心指标</h3>
        <p className="mt-1 text-caption text-fg-tertiary">听歌深度、多样性和完成度的简要概览。</p>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {metrics.map((metric, index) => (
          <MetricCard key={metric.id} metric={metric} index={index} />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1.5fr_1fr]">
        <WeeklyMomentumCard
          days={weeklyMomentum.days}
          totalPlays={weeklyMomentum.totalPlays}
          totalMinutes={weeklyMomentum.totalMinutes}
        />
        <StreakCard
          label={streak.label}
          currentDays={streak.currentDays}
          bestDays={streak.bestDays}
          lastActiveDate={streak.lastActiveDate}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <FavoriteCard label="最爱歌手" value={stats.favoriteArtist} fallback="暂无最爱歌手" />
        <FavoriteCard label="最爱歌曲" value={stats.favoriteSong} fallback="暂无最爱歌曲" />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <InsightTile
          label="听歌趋势"
          value={trendLabel(summary.trend)}
          valueClassName={
            summary.trend === "rising"
              ? "text-success"
              : summary.trend === "cooling"
                ? "text-info"
                : "text-fg"
          }
          detail={`最近7天对比上期：${summary.trendDelta > 0 ? "+" : ""}${summary.trendDelta} 次播放/天`}
        />
        <InsightTile
          label="探索度"
          value={`${summary.explorationScore}%`}
          valueClassName="text-info"
          detail={summary.metrics[1]?.hint || "听歌历史不足。"}
        />
        <InsightTile
          label="重播偏好"
          value={`${summary.replayScore}%`}
          valueClassName="text-warning"
          detail={summary.metrics[2]?.hint || "更多播放后将显示重播行为。"}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Surface
          level="content"
          className="relative overflow-hidden border border-line-strong p-5 shadow-raise backdrop-blur-glass transition-shadow hover:shadow-float"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white/[0.04] to-transparent"
          />
          <div className="relative mb-2 text-caption font-medium text-info">建议下一步</div>
          <div className="relative text-title font-semibold text-fg">{nextAction}</div>
          <div className="relative mt-2 text-body text-fg-secondary">
            基于完成率、跳过率、探索度、重播和当前趋势生成。
          </div>
        </Surface>
        <Surface
          level="content"
          className="relative overflow-hidden border border-line-strong p-5 shadow-raise backdrop-blur-glass transition-shadow hover:shadow-float"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white/[0.04] to-transparent"
          />
          <div className="relative mb-2 text-caption font-medium text-warning">最活跃时段</div>
          <div className="relative text-title font-semibold text-fg">{topWindow.label}</div>
          <div className="relative mt-2 text-body text-fg-secondary">
            {topWindow.count} 次播放在此时段。可用于推荐和默认播放列表时间安排。
          </div>
        </Surface>
      </div>
    </div>
  );
}

function WeeklyMomentumCard({
  days,
  totalPlays,
  totalMinutes,
}: {
  days: WeeklyMomentumDay[];
  totalPlays: number;
  totalMinutes: number;
}) {
  const visibleDays =
    days.length > 0
      ? days
      : Array.from({ length: 7 }, (_, index) => ({
          date: `day-${index}`,
          playCount: 0,
          listenMinutes: 0,
          heightPercent: 0,
        }));

  return (
    <Surface
      level="content"
      as="section"
      className="relative overflow-hidden border border-line-strong p-5 shadow-raise backdrop-blur-glass transition-shadow hover:shadow-float"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-white/[0.04] to-transparent"
      />
      <div className="relative flex items-start justify-between gap-4">
        <div>
          <div className="text-caption text-fg-tertiary">每周势头</div>
          <div className="mt-2 text-title font-semibold tabular-nums text-fg">
            {totalPlays} 次播放
          </div>
          <div className="mt-1 text-body tabular-nums text-fg-secondary">
            {totalMinutes} 分钟 本周
          </div>
        </div>
        <div className="rounded-control border border-sky-400/25 bg-sky-500/12 px-2.5 py-1 text-caption font-medium text-info">
          7 天
        </div>
      </div>
      <div className="relative mt-5 flex h-24 items-end gap-2">
        {visibleDays.map((day) => (
          <div key={day.date} className="flex min-w-0 flex-1 flex-col items-center gap-2">
            <div className="flex h-16 w-full items-end rounded-control bg-surface-base/80 px-1 py-1">
              <div
                className="w-full rounded-control bg-gradient-to-t from-sky-500/70 to-sky-300/95"
                style={{ height: `${Math.max(day.heightPercent, day.playCount > 0 ? 12 : 4)}%` }}
                aria-label={`${day.date}: ${day.playCount} plays`}
              />
            </div>
            <span className="max-w-full truncate text-caption tabular-nums text-fg-tertiary">
              {day.date.slice(5)}
            </span>
          </div>
        ))}
      </div>
    </Surface>
  );
}

function StreakCard({
  label,
  currentDays,
  bestDays,
  lastActiveDate,
}: {
  label: string;
  currentDays: number;
  bestDays: number;
  lastActiveDate: string | null;
}) {
  const percent = bestDays > 0 ? Math.min(100, Math.round((currentDays / bestDays) * 100)) : 0;
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - percent / 100);

  return (
    <Surface
      level="content"
      as="section"
      className="relative overflow-hidden border border-line-strong p-5 shadow-raise backdrop-blur-glass transition-shadow hover:shadow-float"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-white/[0.04] to-transparent"
      />
      <div className="relative flex items-center justify-between">
        <div className="text-caption text-fg-tertiary">连续听歌</div>
        {currentDays > 0 && (
          <span className="rounded-control border border-amber-400/25 bg-amber-500/12 px-2 py-0.5 text-caption font-medium text-warning">
            活跃中
          </span>
        )}
      </div>
      <div className="relative mt-4 flex items-center gap-4">
        <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
          <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
            <circle
              cx="40"
              cy="40"
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="6"
            />
            <circle
              cx="40"
              cy="40"
              r={radius}
              fill="none"
              stroke="#fbbf24"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <span className="absolute text-title font-semibold tabular-nums text-warning">
            {currentDays}
          </span>
        </div>
        <div className="min-w-0">
          <div className="text-title font-semibold text-fg">{label}</div>
          <div className="mt-1 text-body text-fg-secondary">最佳连续：{bestDays} 天</div>
          <div className="mt-1 text-caption text-fg-tertiary">
            最近活跃：{lastActiveDate || "暂无听歌记录"}
          </div>
        </div>
      </div>
    </Surface>
  );
}

function MetricCard({ metric, index }: { metric: MetricCardModel; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04 }}
    >
      <Surface
        level="content"
        className="relative overflow-hidden border border-line-strong p-5 shadow-raise backdrop-blur-glass transition-shadow hover:shadow-float"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white/[0.04] to-transparent"
        />
        <div
          className={`absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-control border ${
            metricAccentBg[metric.id] || "border-line bg-surface-base"
          }`}
        >
          {metricIcons[metric.id] || (
            <BarChart3 className="h-4 w-4 text-fg-tertiary" aria-hidden="true" />
          )}
        </div>
        <div className="relative mb-1 text-display font-semibold tabular-nums text-fg">
          {metric.value}
        </div>
        <div className="relative text-caption text-fg-tertiary">{metric.label}</div>
      </Surface>
    </motion.div>
  );
}

function FavoriteCard({
  label,
  value,
  fallback,
}: {
  label: string;
  value: string | null;
  fallback: string;
}) {
  return (
    <Surface
      level="content"
      className="relative overflow-hidden border border-line-strong p-5 shadow-raise backdrop-blur-glass transition-shadow hover:shadow-float"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white/[0.04] to-transparent"
      />
      <div className="relative mb-2 text-caption text-fg-tertiary">{label}</div>
      <div className="relative truncate text-title font-semibold text-fg">{value || fallback}</div>
    </Surface>
  );
}

function InsightTile({
  label,
  value,
  valueClassName = "text-fg",
  detail,
}: {
  label: string;
  value: string;
  valueClassName?: string;
  detail: string;
}) {
  return (
    <Surface
      level="content"
      className="relative overflow-hidden border border-line-strong p-5 shadow-raise backdrop-blur-glass transition-shadow hover:shadow-float"
    >
      <div className="mb-2 text-caption text-fg-tertiary">{label}</div>
      <div className={`text-title font-semibold tabular-nums ${valueClassName}`}>{value}</div>
      <div className="mt-2 text-body text-fg-secondary">{detail}</div>
    </Surface>
  );
}

function InsightsTab({ stats }: { stats: ListeningStats }) {
  const genreLabels =
    stats.genreDistribution.length > 0
      ? stats.genreDistribution.map((genre) => genre.genre)
      : ["Pop", "Rock", "Jazz", "Classical", "Electronic", "Lofi"];
  const genreData =
    stats.genreDistribution.length > 0
      ? stats.genreDistribution.reduce<Record<string, number>>((acc, genre) => {
          acc[genre.genre] = genre.count;
          return acc;
        }, {})
      : { Pop: 85, Rock: 65, Jazz: 40, Classical: 30, Electronic: 90, Lofi: 55 };
  const dailyTrend = buildDailyHistory(stats)
    .slice()
    .reverse()
    .map((day) => day.playCount);
  const moodHistory = Object.entries(stats.moodDistribution || {}).flatMap(([mood, count]) =>
    Array.from({ length: Math.min(count, 20) }, (_, index) => ({ mood, timestamp: index }))
  );

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <StatsSection title="音乐DNA" caption="基于流派偏好">
          <MusicalDNARadar data={genreData} labels={genreLabels} />
        </StatsSection>
        <StatsSection title="音频质量" caption="播放质量分布">
          <AudioQualityGauge
            qualityData={stats.audioQualityDistribution || {}}
            total={stats.totalPlayCount || 0}
          />
        </StatsSection>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <StatsSection title="24小时听歌时钟" caption="每日活动周期" compact>
          <ListeningClock hourlyData={toStringRecord(stats.hourlyDistribution)} />
        </StatsSection>
        <StatsSection title="活动趋势" caption="最近30天记录" compact>
          <ActivityTrend data={dailyTrend} />
        </StatsSection>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <StatsSection title="专业工具掌握" caption="高级功能使用">
          <ProToolMasteryRadar usage={stats.proToolsUsage || {}} />
        </StatsSection>
        <StatsSection title="情绪流动" caption="来自听歌标签的情绪序列">
          <div className="flex min-h-[220px] flex-col justify-center gap-6">
            <MoodFlow moodHistory={moodHistory} />
            <div className="text-center text-caption leading-relaxed text-fg-tertiary">
              基于已记录的情绪分布生成。更多情绪标签可使此视图更精确。
            </div>
          </div>
        </StatsSection>
      </div>

      <section className="space-y-3">
        <SectionHeader title="每小时活动强度" caption="按小时详细分布" />
        <Surface level="content" className="border border-line p-6">
          <ListeningHeatmap hourlyData={toStringRecord(stats.hourlyDistribution)} />
        </Surface>
      </section>
    </div>
  );
}

function StatsSection({
  title,
  caption,
  compact = false,
  children,
}: {
  title: string;
  caption: string;
  compact?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <SectionHeader title={title} caption={caption} />
      <Surface
        level="content"
        className={`flex items-center justify-center border border-line-strong p-6 shadow-raise backdrop-blur-glass ${
          compact ? "min-h-[300px]" : "min-h-[340px]"
        }`}
      >
        {children}
      </Surface>
    </section>
  );
}

function SectionHeader({ title, caption }: { title: string; caption: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h4 className="text-subhead font-medium text-fg">{title}</h4>
      <span className="text-caption text-fg-tertiary">{caption}</span>
    </div>
  );
}

function AchievementsTab({
  achievements,
  onUnlockAchievement,
}: {
  achievements: Achievement[];
  onUnlockAchievement: (achievementId: string) => void;
}) {
  const spotlight = getAchievementSpotlights(achievements);
  const categories = Object.entries(categoryLabels) as Array<[Achievement["category"], string]>;
  const [selectedCategory, setSelectedCategory] = useState<Achievement["category"]>("listening");
  const filteredAchievements = achievements.filter(
    (achievement) => achievement.category === selectedCategory
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <SpotlightCard
          title="最近解锁"
          empty="暂无最近解锁。"
          achievements={spotlight.unlockedRecently}
        />
        <SpotlightCard
          title="即将达成"
          empty="继续播放更多曲目以解锁下一个目标。"
          achievements={spotlight.nearlyUnlocked}
          showProgress
        />
        <SpotlightCard title="推荐推送" empty="暂无推荐。" achievements={spotlight.recommended} />
      </div>

      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <h3 className="text-subhead font-semibold text-fg">成就系统</h3>
        <div className="flex flex-wrap gap-2">
          {categories.map(([id, name]) => {
            const isSelected = selectedCategory === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSelectedCategory(id)}
                className={`rounded-control px-3 py-1.5 text-body transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                  isSelected
                    ? "bg-emphasis font-semibold text-emphasis-contrast"
                    : "border border-line bg-surface-content text-fg-secondary hover:text-fg"
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filteredAchievements.map((achievement) => (
          <AchievementCard
            key={achievement.id}
            achievement={achievement}
            onUnlockAchievement={onUnlockAchievement}
          />
        ))}
      </div>
    </div>
  );
}

function SpotlightCard({
  title,
  empty,
  achievements,
  showProgress = false,
}: {
  title: string;
  empty: string;
  achievements: Achievement[];
  showProgress?: boolean;
}) {
  return (
    <Surface
      level="content"
      className="border border-line-strong p-5 shadow-raise backdrop-blur-glass"
    >
      <div className="mb-3 text-caption text-fg-tertiary">{title}</div>
      <div className="space-y-2">
        {achievements.length === 0 ? (
          <div className="text-body text-fg-tertiary">{empty}</div>
        ) : (
          achievements.map((achievement) => (
            <div
              key={achievement.id}
              className="rounded-control border border-line bg-surface-base px-3 py-2"
            >
              <div className="flex items-center justify-between gap-3 text-body font-medium text-fg">
                <span className="truncate">{achievement.nameEn || achievement.name}</span>
                <span className="shrink-0 text-caption tabular-nums text-fg-tertiary">
                  {achievement.progress}/{achievement.total}
                </span>
              </div>
              <div className="mt-1 text-caption text-fg-tertiary">
                {achievement.descriptionEn || achievement.description}
              </div>
              {showProgress && (
                <ProgressBar current={achievement.progress} total={achievement.total} />
              )}
            </div>
          ))
        )}
      </div>
    </Surface>
  );
}

function AchievementCard({
  achievement,
  onUnlockAchievement,
}: {
  achievement: Achievement;
  onUnlockAchievement: (achievementId: string) => void;
}) {
  const title = achievement.nameEn || achievement.name;
  const description = achievement.descriptionEn || achievement.description;

  return (
    <Surface
      level="content"
      className={`border p-5 backdrop-blur-glass transition-all ${
        achievement.unlocked
          ? "border-emerald-400/35 shadow-raise hover:shadow-float"
          : "border-line opacity-75"
      }`}
    >
      <div className="flex items-start gap-4">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-control border ${
            achievement.unlocked
              ? "border-emerald-400/35 bg-emerald-500/15 text-success shadow-glow"
              : "border-line bg-surface-base text-fg-tertiary"
          }`}
        >
          <Trophy className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <div className="font-semibold text-fg">{title}</div>
            {achievement.unlocked && (
              <span className="rounded-control border border-emerald-400/25 bg-emerald-500/12 px-2 py-0.5 text-caption font-medium text-success">
                已解锁
              </span>
            )}
          </div>
          <div className="mt-1 text-body text-fg-secondary">{description}</div>
          <ProgressBar current={achievement.progress} total={achievement.total} />
          {!achievement.unlocked && process.env.NODE_ENV === "development" && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onUnlockAchievement(achievement.id)}
              className="mt-3"
            >
              开发中解锁
            </Button>
          )}
        </div>
      </div>
    </Surface>
  );
}

function ProgressBar({ current, total }: { current: number; total: number }) {
  const percent = Math.min(100, total > 0 ? (current / total) * 100 : 0);
  return (
    <div className="mt-3">
      <div className="mb-1 text-caption tabular-nums text-fg-tertiary">
        进度：{current} / {total}
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-base">
        <div
          className="h-full bg-gradient-to-r from-sky-400 to-emerald-400"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

function DailyHistoryTab({ stats }: { stats: ListeningStats }) {
  const dailyData = buildDailyHistory(stats);

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-subhead font-semibold text-fg">每日历史</h3>
        <p className="mt-1 text-caption text-fg-tertiary">最近听歌活动，按最新排序。</p>
      </div>

      {dailyData.length === 0 ? (
        <div className="py-12 text-center">
          <Calendar className="mx-auto mb-3 h-8 w-8 text-fg-tertiary" aria-hidden="true" />
          <h3 className="mb-1 text-subhead font-semibold text-fg">暂无每日数据</h3>
          <p className="text-body text-fg-secondary">开始听歌后，每日统计将显示在此。</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {dailyData.slice(0, 10).map((data) => (
            <Surface
              key={data.date}
              level="content"
              className="border border-line-strong p-4 shadow-raise backdrop-blur-glass transition-shadow hover:shadow-float"
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-body font-semibold tabular-nums text-fg">{data.date}</div>
                  <div className="text-caption tabular-nums text-fg-secondary">
                    {data.playCount} 次播放 - {data.listenMinutes} 分钟
                  </div>
                </div>
                <BarChart3 className="h-4 w-4 text-fg-tertiary" aria-hidden="true" />
              </div>
            </Surface>
          ))}
        </div>
      )}
    </div>
  );
}

function trendLabel(trend: "rising" | "steady" | "cooling"): string {
  if (trend === "rising") return "上升";
  if (trend === "cooling") return "降温";
  return "平稳";
}

function toStringRecord(record: Record<number, number>): Record<string, number> {
  return Object.entries(record || {}).reduce<Record<string, number>>((acc, [key, value]) => {
    acc[key] = Number(value) || 0;
    return acc;
  }, {});
}
