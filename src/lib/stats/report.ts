import { MOOD_AREAS, areaAt, type MoodArea, type Spot } from "@/lib/emotion/moodMap";
import { formatArtist } from "@/lib/library/artistName";
import { readStreak } from "@/lib/stats/listeningStreak";
import {
  isKnownName,
  startOfMonth,
  startOfWeek,
  type ListeningHistoryMap,
} from "@/lib/stats/listeningHistory";
import type { RingDay } from "@/lib/stats/rings";
import { fillRecentDays, localDay } from "@/lib/stats/viewModels";
import type { ListeningStats } from "@/store/statsAchievementsStore";
import type { Song } from "@/types/song";

/** 听歌报告：每一页的数都从已有的播放记录里算出来，没有记录的页就不出现 */

export type ReportSpan = "week" | "month" | "all";
export const REPORT_SPANS = [
  ["all", "全部"],
  ["month", "这个月"],
  ["week", "这周"],
] as const satisfies readonly (readonly [ReportSpan, string])[];

/** 每首歌的次数和时长只留最近放过的这么多首 */
const HISTORY_KEEPS = 150;
const DAYS_KEPT = 90;
const TOP_SONGS = 10;
const TOP_ARTISTS = 8;
/** 有位置的歌少于这么多，说不出偏哪种心情 */
const MOOD_NEEDS = 5;

export interface ReportSong {
  song: Song;
  plays: number;
}

export interface ReportMood {
  area: MoodArea;
  plays: number;
}

export interface ListeningReport {
  span: ReportSpan;
  /** 哪天到哪天 */
  range: string;
  plays: number;
  seconds: number;
  /** 听过多少首、多少位。isMin 是记录只留得下这么多，实际可能更多 */
  songCount: number;
  artistCount: number;
  isMin: boolean;
  /** 从第一天到今天，没听歌的那天是 0；「全部」最多 90 天 */
  days: RingDay[];
  busiest: RingDay | null;
  streak: { current: number; best: number } | null;
  songs: ReportSong[];
  /** 放得最多的那首一共听了多少秒，从开始记算起 */
  topSeconds: number;
  artists: { name: string; plays: number }[];
  /** 24 个钟头各放了几次。只有从开始到现在的，没有按周按月分开记 */
  hours: number[] | null;
  peakHour: number;
  /** 九片各放了几次；moodSongs 是其中有位置的歌有几首 */
  moods: ReportMood[] | null;
  moodSongs: number;
}

export interface ReportSource {
  span: ReportSpan;
  /** 不传就是此刻 */
  now?: number;
  history: Readonly<ListeningHistoryMap>;
  artistPlays: { artist: string; playCount: number }[];
  stats: ListeningStats;
  /** 这首歌在情感矩阵里的位置 */
  placeOf: (songId: string) => Spot | undefined;
}

export const dayText = (date: string): string => {
  const [year, month, day] = date.split("-").map(Number);
  return `${year} 年 ${month} 月 ${day} 日`;
};

export function timeText(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return "不到 1 分钟";
  if (minutes < 60) return `${minutes} 分钟`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} 小时${rest ? ` ${rest} 分钟` : ""}`;
}

/** 「听了 3 分钟」「听了不到 1 分钟」：汉字和数字之间才留空格 */
export const listenedText = (seconds: number): string =>
  `听了 ${timeText(seconds)}`.replace("了 不", "了不");

export function hourText(hour: number): string {
  const part =
    hour < 5
      ? "凌晨"
      : hour < 8
        ? "清早"
        : hour < 12
          ? "上午"
          : hour < 14
            ? "中午"
            : hour < 18
              ? "下午"
              : "晚上";
  return `${part} ${hour > 12 ? hour - 12 : hour} 点`;
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** 一首歌几位歌手的，每位都算一次；没写歌手的不算 */
function countArtists(rows: { artist: string; playCount: number }[]) {
  const plays = new Map<string, number>();
  for (const { artist, playCount } of rows) {
    const names = new Set(artist.split(/[;；、]/).map((name) => name.trim()));
    for (const name of names) {
      if (isKnownName(name)) plays.set(name, (plays.get(name) ?? 0) + playCount);
    }
  }
  return [...plays].map(([name, count]) => ({ name, plays: count }));
}

/** 这段时间没放过歌就返回 null */
export function buildReport(source: ReportSource): ListeningReport | null {
  const { span, now = Date.now(), history, stats, placeOf } = source;
  const isAll = span === "all";
  const from = isAll ? 0 : span === "week" ? startOfWeek(now) : startOfMonth(now);
  const today = localDay(new Date(now));
  const firstDay = localDay(new Date(from));

  const recorded = (stats.dailyPlayData || [])
    .filter((day) => day.playCount > 0 && day.date <= today && (isAll || day.date >= firstDay))
    .sort((a, b) => a.date.localeCompare(b.date));
  const plays = isAll ? stats.totalPlayCount : sum(recorded.map((day) => day.playCount));
  if (plays <= 0) return null;

  const start = isAll ? recorded[0]?.date : firstDay;
  const filled = fillRecentDays(recorded, DAYS_KEPT);
  const days = start ? filled.filter((day) => day.date >= start) : [];

  const heard = Object.values(history)
    .filter((record) => record.lastPlayedAt >= from)
    .map((record) => ({
      record,
      song: record.song,
      plays: isAll
        ? record.playCount
        : span === "week"
          ? record.weekPlayCount
          : record.monthPlayCount,
    }))
    .filter((item) => item.plays > 0)
    .sort((a, b) => b.plays - a.plays || b.record.totalListenTime - a.record.totalListenTime);

  const played = heard.map((item) => ({ artist: item.song.artist || "", playCount: item.plays }));
  // 「全部」用单独记的那份：排行只留 150 首，早先的会被挤掉
  const kept = isAll && source.artistPlays.length > 0 ? source.artistPlays : played;
  const artists = countArtists(kept).sort((a, b) => b.plays - a.plays);

  const hours = Array.from({ length: 24 }, (_, hour) => stats.hourlyDistribution?.[hour] || 0);
  const placed = heard.flatMap((item) => {
    const place = placeOf(item.song.id);
    return place ? [{ area: areaAt(place), plays: item.plays }] : [];
  });

  const streak = readStreak(stats);
  return {
    span,
    range: isAll
      ? `到 ${dayText(today)}为止`
      : firstDay === today
        ? dayText(today)
        : `${dayText(firstDay)}到 ${dayText(today)}`,
    plays,
    seconds: isAll ? stats.totalListenTime : sum(recorded.map((day) => day.listenTime)),
    songCount: isAll ? Math.max(stats.uniqueSongs, heard.length) : heard.length,
    artistCount: isAll ? Math.max(stats.uniqueArtists, artists.length) : artists.length,
    isMin: !isAll && heard.length >= HISTORY_KEEPS,
    days,
    busiest: recorded.reduce<RingDay | null>(
      (best, day) => (!best || day.listenTime > best.listenTime ? day : best),
      null
    ),
    streak: streak && { current: streak.current, best: streak.best },
    songs: heard.slice(0, TOP_SONGS).map((item) => ({ song: item.song, plays: item.plays })),
    topSeconds: (heard[0]?.record.totalListenTime ?? 0) / 1000,
    artists: artists.slice(0, TOP_ARTISTS),
    hours: sum(hours) > 0 ? hours : null,
    peakHour: hours.indexOf(Math.max(...hours)),
    moods:
      placed.length < MOOD_NEEDS
        ? null
        : MOOD_AREAS.map((area) => ({
            area,
            plays: sum(placed.filter((item) => item.area === area).map((item) => item.plays)),
          })),
    moodSongs: placed.length,
  };
}

/** 复制出去的文字版 */
export function reportText(report: ListeningReport): string {
  const { songs, artists, hours, peakHour, streak } = report;
  const title = REPORT_SPANS.find(([id]) => id === report.span)![1];
  return [
    `听歌报告（${title}，${report.range}）`,
    `放了 ${report.plays} 次，${listenedText(report.seconds)}`,
    songs.length > 0 && "",
    songs.length > 0 && "放得最多的歌",
    ...songs.map(
      ({ song, plays }, index) =>
        `${index + 1}. ${song.title}，${formatArtist(song.artist)}，${plays} 次`
    ),
    artists.length > 0 && "",
    artists.length > 0 && `放得最多的歌手：${artists.map(({ name }) => name).join("、")}`,
    hours && `最常在${hourText(peakHour)}听歌`,
    streak && streak.best > 1 && `最长连着听了 ${streak.best} 天`,
  ]
    .filter((line) => typeof line === "string")
    .join("\n");
}
