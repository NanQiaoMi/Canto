/** 连续听歌天数，日期为本地 YYYY-MM-DD。 */
export interface ListeningStreak {
  current: number;
  best: number;
  lastDate: string;
}

/** 随统计一起存。单独记，不依赖只留 90 天的每日明细。 */
export interface StreakRecord {
  /** 旧数据没有；读取一律走 readStreak。 */
  listeningStreak?: ListeningStreak;
}

interface StreakSource extends StreakRecord {
  dailyPlayData?: { date: string; playCount: number }[];
}

/** 两个 YYYY-MM-DD 之间差几天；按日历日算，不受夏令时影响。 */
function daysBetween(left: string, right: string): number {
  const leftTime = Date.parse(`${left}T00:00:00.000Z`);
  const rightTime = Date.parse(`${right}T00:00:00.000Z`);
  if (!Number.isFinite(leftTime) || !Number.isFinite(rightTime)) return 0;
  return Math.round((rightTime - leftTime) / 86_400_000);
}

/**
 * 在 day 这天听了歌之后的连续天数。同一天重复听、往西飞日期退了一天，都不变；
 * 退得更多说明上次的系统时间不对，重新数，免得一直卡到那个日期。
 */
export function extendStreak(streak: ListeningStreak | null, day: string): ListeningStreak {
  if (!streak) return { current: 1, best: 1, lastDate: day };
  const gap = daysBetween(streak.lastDate, day);
  if (gap === 0 || gap === -1) return streak;
  const current = gap === 1 ? streak.current + 1 : 1;
  return { current, best: Math.max(streak.best, current), lastDate: day };
}

/** 已记下的连续天数；旧数据没有这个字段，就从留存的每日明细推算。没听过歌返回 null。 */
export function readStreak(stats: StreakSource): ListeningStreak | null {
  if (stats.listeningStreak) return stats.listeningStreak;
  return (stats.dailyPlayData || [])
    .filter((row) => (row.playCount || 0) > 0)
    .map((row) => row.date)
    .sort()
    .reduce<ListeningStreak | null>(extendStreak, null);
}
