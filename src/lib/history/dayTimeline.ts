/** 听歌时间线：把日志里每次放歌的时间排成一天。只用记下来的时间，没有的不补 */
import type { JournalPlayEvent } from "@/lib/journal/listeningJournal";
import { localDay } from "@/lib/stats/viewModels";

export interface TimelinePlay {
  songId: string;
  at: number;
  /** 听了多少秒；只知道放过、没记时长的是 null */
  seconds: number | null;
}

export interface Stretch {
  /** 从早到晚 */
  plays: TimelinePlay[];
  start: number;
  end: number;
  seconds: number;
}

export interface Timeline {
  /** 本地日期 → 这天放的，从早到晚 */
  days: Record<string, TimelinePlay[]>;
  /** 没有时间的旧记录，按原来的先后 */
  untimed: string[];
}

interface PlayedSong {
  id: string;
  playedAt: number;
}

/** 隔这么久没放歌，就算断开 */
export const BREAK_MS = 20 * 60_000;
/** 两处记录差这么近是同一次播放 */
const SAME_PLAY_MS = 5 * 60_000;
export const DAY_MS = 24 * 60 * 60_000;

const isTime = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

/** 日志按次记，「最近放过」每首只记最后一次；合在一起，同一次不算两遍 */
export function buildTimeline(
  eventsByDate: Readonly<Record<string, readonly JournalPlayEvent[]>>,
  recent: readonly PlayedSong[]
): Timeline {
  const plays: TimelinePlay[] = [];
  const untimed: string[] = [];
  for (const events of Object.values(eventsByDate)) {
    if (!Array.isArray(events)) continue;
    for (const event of events as (JournalPlayEvent | null)[]) {
      if (!event?.songId) continue;
      if (!isTime(event.playedAt)) untimed.push(event.songId);
      else {
        plays.push({
          songId: event.songId,
          at: event.playedAt,
          seconds: event.listenSeconds > 0 ? event.listenSeconds : null,
        });
      }
    }
  }
  const timesOf = new Map<string, number[]>();
  for (const { songId, at } of plays) timesOf.set(songId, [...(timesOf.get(songId) ?? []), at]);
  for (const { id, playedAt } of recent) {
    if (!isTime(playedAt)) untimed.push(id);
    else if (!timesOf.get(id)?.some((at) => Math.abs(at - playedAt) < SAME_PLAY_MS)) {
      plays.push({ songId: id, at: playedAt, seconds: null });
    }
  }
  const days: Record<string, TimelinePlay[]> = {};
  for (const play of plays.sort((a, b) => a.at - b.at)) {
    (days[localDay(new Date(play.at))] ??= []).push(play);
  }
  return { days, untimed: [...new Set(untimed)] };
}

/** 中间没断开的算一段。plays 要从早到晚 */
export function buildStretches(plays: readonly TimelinePlay[]): Stretch[] {
  const stretches: Stretch[] = [];
  for (const play of plays) {
    const last = stretches.at(-1);
    const end = play.at + (play.seconds ?? 0) * 1000;
    if (last && play.at - last.end < BREAK_MS) {
      last.plays.push(play);
      last.end = Math.max(last.end, end);
      last.seconds += play.seconds ?? 0;
    } else {
      stretches.push({ plays: [play], start: play.at, end, seconds: play.seconds ?? 0 });
    }
  }
  return stretches;
}

/** 一天里走到哪了，0 到 1 */
export function dayFraction(at: number): number {
  const date = new Date(at);
  return (date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60) / (24 * 60);
}

export const clockText = (at: number): string => {
  const date = new Date(at);
  return `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;
};

export const partOfDay = (at: number): string => {
  const hour = new Date(at).getHours();
  if (hour < 5) return "凌晨";
  if (hour < 8) return "清早";
  if (hour < 12) return "上午";
  if (hour < 14) return "中午";
  return hour < 18 ? "下午" : "晚上";
};

/** 「2026-12-29」写成「12月29日 星期二」；不是今年的带上年份 */
export function dayName(date: string, now = new Date()): string {
  const [year, month, day] = date.split("-").map(Number);
  const week = "日一二三四五六"[new Date(year, month - 1, day).getDay()];
  const text = `${month}月${day}日 星期${week}`;
  return year === now.getFullYear() ? text : `${year}年${text}`;
}

/** 断开多久 */
export function gapText(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `隔了 ${minutes} 分钟`;
  const rest = minutes % 60;
  return `隔了 ${Math.floor(minutes / 60)} 小时${rest ? ` ${rest} 分` : ""}`;
}
