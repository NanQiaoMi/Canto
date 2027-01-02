import { afterEach, describe, expect, it } from "vitest";
import type { JournalPlayEvent } from "@/lib/journal/listeningJournal";
import {
  PRINT_SLOPE,
  buildCalendar,
  monthsWithRecords,
  placeDays,
  printEdge,
  sumCalendar,
  summaryLines,
  type EventsByDate,
} from "./listeningCalendar";

const play = (songId: string, listenSeconds: number, playedAt = 0): JournalPlayEvent => ({
  songId,
  listenSeconds,
  playedAt,
});
const now = new Date(2026, 11, 29, 12);
const find = (events: EventsByDate, date: string) => {
  const [year, month] = date.split("-").map(Number);
  return buildCalendar(events, year, month, now)
    .flat()
    .find((day) => day.date === date && !day.isOutside)!;
};

describe("听歌日历", () => {
  const zone = process.env.TZ;
  afterEach(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });

  it("从周一排起，前后凑满整周；跨年、闰年和正好四周的月份都对", () => {
    const december = buildCalendar({}, 2026, 12, now);
    expect(december).toHaveLength(5);
    expect(december[0][0]).toMatchObject({ date: "2026-11-30", isOutside: true });
    expect(december[0][1]).toMatchObject({ date: "2026-12-01", isOutside: false });
    expect(december.at(-1)!.at(-1)!.date).toBe("2027-01-03");

    const inside = (year: number, month: number) =>
      buildCalendar({}, year, month, now)
        .flat()
        .filter((day) => !day.isOutside).length;
    expect(inside(2028, 2)).toBe(29);
    expect(inside(2026, 2)).toBe(28);
    expect(inside(2100, 2)).toBe(28);
    expect(buildCalendar({}, 2027, 2, now)).toHaveLength(4);
    expect(buildCalendar({}, 2026, 8, now)).toHaveLength(6);
  });

  it("换时区、过夏令时，日期既不重复也不跳过", () => {
    for (const zoneName of ["America/New_York", "Asia/Shanghai", "Pacific/Apia", "UTC"]) {
      process.env.TZ = zoneName;
      for (const [year, month] of [
        [2026, 3],
        [2026, 11],
        [2011, 12],
      ]) {
        const days = buildCalendar({ "2026-03-08": [play("a", 60)] }, year, month, now).flat();
        const own = days.filter((day) => !day.isOutside);
        expect(own.map((day) => day.day)).toEqual(own.map((_, index) => index + 1));
        expect(days.findIndex((day) => day.day === 1)).toBeLessThan(7);
        if (month === 3) expect(own[7].seconds).toBe(60);
      }
    }
  });

  it("取当天听得最久的那首，一样久取后放的", () => {
    const events = {
      "2026-12-24": [play("a", 100, 1), play("b", 60, 2), play("b", 60, 3)],
      "2026-12-25": [play("a", 90, 5), play("b", 90, 9), play("c", 90, 7)],
    };
    const eve = find(events, "2026-12-24");
    expect(eve).toMatchObject({ songId: "b", seconds: 220, songCount: 2, plays: 3, isCut: false });
    expect(eve.songs).toEqual([
      { songId: "b", seconds: 120 },
      { songId: "a", seconds: 100 },
    ]);
    expect(find(events, "2026-12-25").songId).toBe("b");
  });

  it("和这个月听得最久的一天比，别的月份不掺进来", () => {
    const events = {
      "2026-11-30": [play("a", 9000)],
      "2026-12-01": [play("a", 300)],
      "2026-12-02": [play("a", 600)],
    };
    expect(find(events, "2026-12-01").share).toBe(0.5);
    expect(find(events, "2026-12-02").share).toBe(1);
    expect(find(events, "2026-12-03")).toMatchObject({ share: 0, songId: null, songCount: 0 });
    expect(buildCalendar(events, 2026, 12, now)[0][0]).toMatchObject({ seconds: 0, share: 0 });
  });

  it("今天不算以后，明天算", () => {
    expect(find({}, "2026-12-29").isFuture).toBe(false);
    expect(find({}, "2026-12-30").isFuture).toBe(true);
  });

  it("存坏了的记录跳过，不影响别的", () => {
    const events = {
      "2026-12-20": [
        null,
        {},
        play("", 60),
        play("a", NaN),
        play("a", -5),
        play("a", 0),
        play("ok", 30, NaN),
      ],
      "2026-12-21": "坏的",
      "2026-12-22": [],
      "2026-02-30": [play("a", 60)],
      "2026-13-01": [play("a", 60)],
      "2026-1-5": [play("a", 60)],
      nonsense: [play("a", 60)],
      "2026-03-01": [play("a", 60)],
      "2025-12-31": [play("a", 60)],
    } as unknown as EventsByDate;
    expect(find(events, "2026-12-20")).toMatchObject({ seconds: 30, songId: "ok", plays: 1 });
    expect(find(events, "2026-12-21").seconds).toBe(0);
    expect(monthsWithRecords(events)).toEqual(["2025-12", "2026-03", "2026-12"]);
    expect(monthsWithRecords({})).toEqual([]);
  });

  it("日志留满的那天说得出可能不全", () => {
    const full = Array.from({ length: 25 }, (_, index) => play(`s${index}`, 60, index));
    expect(find({ "2026-12-20": full }, "2026-12-20").isCut).toBe(true);
    expect(find({ "2026-12-20": full.slice(1) }, "2026-12-20").isCut).toBe(false);
  });

  it("写得出一共几天、哪天最久；只有一天就不说最久", () => {
    const events = { "2026-12-01": [play("a", 3600)], "2026-12-03": [play("a", 7500)] };
    const lines = (from: EventsByDate) =>
      summaryLines(sumCalendar(buildCalendar(from, 2026, 12, now)));
    expect(lines(events)).toEqual([
      "记下了 2 天，一共听了 3 小时 5 分钟。",
      "最久的是 12 月 3 日，2 小时 5 分钟。",
    ]);
    expect(lines({ "2026-12-01": [play("a", 60)] })).toHaveLength(1);
    expect(lines({})).toEqual([]);
  });

  it("印出来的面积跟着时长走：没听不印，最久的印满，一点点也看得见", () => {
    const area = (share: number) => {
      const edge = printEdge(share);
      const steps = 2000;
      let total = 0;
      for (let i = 0; i < steps; i += 1) {
        const top = edge - (PRINT_SLOPE * (i + 0.5)) / steps;
        total += 1 - Math.min(1, Math.max(0, top));
      }
      return total / steps;
    };
    expect(area(0)).toBe(0);
    expect(area(1)).toBeCloseTo(1, 3);
    expect(area(0.001)).toBeGreaterThan(0.13);
    for (const share of [0.05, 0.3, 0.5, 0.62, 0.9]) {
      expect(area(share)).toBeCloseTo(0.14 + 0.86 * share, 2);
    }
  });

  it("六周的月份也放得进图片，不压到下面的字；别的月份的日子不印", () => {
    const placed = placeDays(buildCalendar({ "2026-08-31": [play("a", 60)] }, 2026, 8, now));
    expect(placed).toHaveLength(31);
    expect(Math.max(...placed.map((item) => item.y + item.size))).toBeLessThan(1740);
    expect(Math.max(...placed.map((item) => item.x + item.size))).toBeLessThanOrEqual(1488);
    expect(placed.filter((item) => item.print.length > 0).map((item) => item.day.day)).toEqual([
      31,
    ]);
  });
});
