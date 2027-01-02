import type { JournalPlayEvent } from "@/lib/journal/listeningJournal";
import { listenedText, timeText } from "@/lib/stats/report";
import { localDay } from "@/lib/stats/viewModels";

/** 听歌日历：一格是一天，听得越久印得越满。画面和存成的图片共用这一份算法 */

export type EventsByDate = Readonly<Record<string, readonly JournalPlayEvent[]>>;

/** 日志里一天最多留这么多次，再多的时候最早的会被挤掉 */
const PLAYS_KEPT = 25;

export interface CalendarSong {
  songId: string;
  seconds: number;
}

export interface CalendarDay {
  /** 日志自己的本地日期：2026-12-29 */
  date: string;
  /** 几号 */
  day: number;
  seconds: number;
  /** 听得最久的那首；一样久取后放的。没听歌是 null */
  songId: string | null;
  songCount: number;
  /** 从久到短 */
  songs: CalendarSong[];
  /** 放了几次；isCut 是日志放不下了，早些时候的没留住 */
  plays: number;
  isCut: boolean;
  /** 和这个月听得最久的一天比，0 到 1 */
  share: number;
  isFuture: boolean;
  /** 前后两个月补进来凑满一周的，不带记录 */
  isOutside: boolean;
}

export interface CalendarSummary {
  /** 有几天听了歌 */
  days: number;
  seconds: number;
  busiest: CalendarDay | null;
}

const pad = (value: number) => String(value).padStart(2, "0");
/** 只拿 UTC 当算盘用，数格子不受夏令时影响；和真实时刻无关 */
const civil = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month - 1, day));
const daysIn = (year: number, month: number) => civil(year, month + 1, 0).getUTCDate();

function readDate(date: string): { month: string; day: number } | null {
  const parts = /^([1-9]\d{3})-(0[1-9]|1[0-2])-(\d{2})$/.exec(date);
  if (!parts) return null;
  const day = Number(parts[3]);
  if (day < 1 || day > daysIn(Number(parts[1]), Number(parts[2]))) return null;
  return { month: `${parts[1]}-${parts[2]}`, day };
}

/** 存坏了的、没有时长的都不算 */
function readEvents(events: unknown): JournalPlayEvent[] {
  if (!Array.isArray(events)) return [];
  return (events as (JournalPlayEvent | null | undefined)[]).filter(
    (event): event is JournalPlayEvent =>
      typeof event?.songId === "string" &&
      event.songId !== "" &&
      Number.isFinite(event.listenSeconds) &&
      event.listenSeconds > 0
  );
}

function readDay(events: JournalPlayEvent[]) {
  const songs = new Map<string, CalendarSong & { last: number }>();
  events.forEach(({ songId, listenSeconds, playedAt }, index) => {
    const song = songs.get(songId) ?? { songId, seconds: 0, last: -1 };
    song.seconds += listenSeconds;
    // 时间也存坏了，就按记下的先后
    song.last = Math.max(song.last, Number.isFinite(playedAt) ? playedAt : index);
    songs.set(songId, song);
  });
  const sorted = [...songs.values()].sort((a, b) => b.seconds - a.seconds || b.last - a.last);
  return {
    seconds: sorted.reduce((total, song) => total + song.seconds, 0),
    songId: sorted[0]?.songId ?? null,
    songCount: sorted.length,
    songs: sorted.map(({ songId, seconds }) => ({ songId, seconds })),
    plays: events.length,
    isCut: events.length >= PLAYS_KEPT,
  };
}

/** 有记录的月份，从早到晚：2026-12 */
export function monthsWithRecords(eventsByDate: EventsByDate): string[] {
  const months = new Set<string>();
  for (const [date, events] of Object.entries(eventsByDate ?? {})) {
    const found = readDate(date);
    if (found && !months.has(found.month) && readEvents(events).length > 0) months.add(found.month);
  }
  return [...months].sort();
}

/** 一个月，从周一排起，前后凑满整周。month 是 1 到 12 */
export function buildCalendar(
  eventsByDate: EventsByDate,
  year: number,
  month: number,
  now = new Date()
): CalendarDay[][] {
  const today = localDay(now);
  const lead = (civil(year, month, 1).getUTCDay() + 6) % 7;
  const cells = Math.ceil((lead + daysIn(year, month)) / 7) * 7;
  const days = Array.from({ length: cells }, (_, index): CalendarDay => {
    const at = civil(year, month, index - lead + 1);
    const date = `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`;
    const isOutside = at.getUTCMonth() !== month - 1;
    return {
      date,
      day: at.getUTCDate(),
      ...readDay(isOutside ? [] : readEvents(eventsByDate[date])),
      share: 0,
      isFuture: date > today,
      isOutside,
    };
  });
  const most = Math.max(...days.map((day) => day.seconds));
  if (most > 0) for (const day of days) day.share = day.seconds / most;
  return Array.from({ length: cells / 7 }, (_, week) => days.slice(week * 7, week * 7 + 7));
}

/** 同上，月份写成 2026-12 */
export function buildMonth(eventsByDate: EventsByDate, month: string): CalendarDay[][] {
  const [year, number] = month.split("-").map(Number);
  return buildCalendar(eventsByDate, year, number);
}

export function sumCalendar(weeks: CalendarDay[][]): CalendarSummary {
  const heard = weeks.flat().filter((day) => day.seconds > 0);
  return {
    days: heard.length,
    seconds: heard.reduce((total, day) => total + day.seconds, 0),
    busiest: heard.find((day) => day.share === 1) ?? null,
  };
}

export const monthDayText = (date: string): string => {
  const [, month, day] = date.split("-").map(Number);
  return `${month} 月 ${day} 日`;
};

export function summaryLines({ days, seconds, busiest }: CalendarSummary): string[] {
  if (!busiest) return [];
  return [
    `记下了 ${days} 天，一共${listenedText(seconds)}。`,
    ...(days > 1 ? [`最久的是 ${monthDayText(busiest.date)}，${timeText(busiest.seconds)}。`] : []),
  ];
}

/** 斜边和全站同一个角度：往右 1，往上 0.9（42°） */
export const PRINT_SLOPE = 0.9;
/** 听得再少也印得出一角 */
const LEAST = 0.14;

/**
 * 斜边左端离格子顶上多远（格高的几倍），斜边右下方是印出来的部分。
 * 按面积算：听了一半那么久，大约就印一半。
 */
export function printEdge(share: number): number {
  if (share <= 0) return 1 + PRINT_SLOPE;
  const blank = 1 - (LEAST + (1 - LEAST) * Math.min(1, share));
  const corner = PRINT_SLOPE / 2;
  if (blank <= corner) return Math.sqrt(2 * PRINT_SLOPE * blank);
  if (blank <= 1 - corner) return blank + corner;
  return 1 + PRINT_SLOPE - Math.sqrt(2 * PRINT_SLOPE * (1 - blank));
}

/** 存成图片：1600×2000 的一张纸 */
const WIDTH = 1600;
const HEIGHT = 2000;
const LEFT = 112;
const GRID_TOP = 500;
const PITCH = (WIDTH - LEFT * 2) / 7;
const CELL = 184;

const PAPER = "#F5F1E8";
const INK = "#191715";
const SOFT = "#5C564E";

export interface PlacedDay {
  day: CalendarDay;
  x: number;
  y: number;
  size: number;
  /** 印出来的那块，会超出格子，画时按格子裁掉；没听歌是空的 */
  print: [number, number][];
}

/** 这个月的每一天放在纸上哪里 */
export function placeDays(weeks: CalendarDay[][]): PlacedDay[] {
  return weeks.flatMap((week, row) =>
    week.flatMap((day, column): PlacedDay[] => {
      if (day.isOutside) return [];
      const x = LEFT + column * PITCH;
      const y = GRID_TOP + row * PITCH;
      const edge = y + printEdge(day.share) * CELL;
      const print: [number, number][] =
        day.seconds > 0
          ? [
              [x, edge],
              [x + CELL, edge - PRINT_SLOPE * CELL],
              [x + CELL, y + CELL * 2],
              [x, y + CELL * 2],
            ]
          : [];
      return [{ day, x, y, size: CELL, print }];
    })
  );
}

export interface CalendarPicture {
  weeks: CalendarDay[][];
  year: number;
  month: number;
  /** 正方形的封面；没有的歌印成一块墨 */
  covers: ReadonlyMap<string, CanvasImageSource>;
  /** 最底下那条粗线的颜色 */
  color: string;
  font: string;
}

export function drawCalendarPicture(
  canvas: HTMLCanvasElement,
  { weeks, year, month, covers, color, font }: CalendarPicture
): void {
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas unavailable");
  const write = (text: string, x: number, y: number, style: string, fill = INK) => {
    context.fillStyle = fill;
    context.font = `${style} ${font}`;
    context.fillText(text, x, y);
  };
  context.fillStyle = PAPER;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.textBaseline = "alphabetic";
  write(`${month} 月`, LEFT - 12, 352, "900 300px");
  context.textAlign = "right";
  write("听歌日历", WIDTH - LEFT, 270, "900 76px");
  write(`${year} 年`, WIDTH - LEFT, 344, "700 46px");
  context.textAlign = "left";
  [..."一二三四五六日"].forEach((name, index) =>
    write(name, LEFT + index * PITCH, GRID_TOP - 24, "700 36px", SOFT)
  );

  for (const { day, x, y, size, print } of placeDays(weeks)) {
    if (print.length > 0) {
      context.save();
      context.beginPath();
      context.rect(x, y, size, size);
      context.clip();
      context.beginPath();
      print.forEach(([px, py], index) => context[index ? "lineTo" : "moveTo"](px, py));
      context.closePath();
      context.clip();
      context.fillStyle = INK;
      context.fillRect(x, y, size, size);
      const cover = day.songId === null ? undefined : covers.get(day.songId);
      if (cover) context.drawImage(cover, x, y, size, size);
      context.restore();
      context.strokeStyle = INK;
      context.globalAlpha = 0.3;
      context.lineWidth = 2;
      context.strokeRect(x + 1, y + 1, size - 2, size - 2);
      context.globalAlpha = 1;
    }
    context.font = `700 36px ${font}`;
    // 数字底下垫一块纸，压在什么封面上都看得清
    context.fillStyle = PAPER;
    context.fillRect(x, y, context.measureText(String(day.day)).width + 20, 48);
    write(String(day.day), x + 4, y + 36, "700 36px", day.seconds > 0 ? INK : SOFT);
  }

  context.fillStyle = color;
  context.fillRect(LEFT, HEIGHT - 260, WIDTH - LEFT * 2, 16);
  summaryLines(sumCalendar(weeks)).forEach((line, index) =>
    write(line, LEFT, HEIGHT - 170 + index * 62, "400 40px")
  );
  context.textAlign = "right";
  write("CANTO", WIDTH - LEFT, HEIGHT - 108, "700 40px");
}
