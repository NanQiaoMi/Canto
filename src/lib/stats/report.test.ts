import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ListeningStats } from "@/store/statsAchievementsStore";
import { DEFAULT_STATS } from "@/store/statsAchievements/defaults";
import type { ListeningRecord } from "./listeningHistory";
import { buildReport, hourText, reportText, timeText, type ReportSource } from "./report";

// 2026-12-29 是周二，这周从 28 日算起
const NOW = new Date(2026, 11, 29, 12).getTime();
const at = (month: number, day: number) => new Date(2026, month - 1, day, 10).getTime();

const record = (
  id: string,
  artist: string,
  [all, month, week]: [number, number, number],
  lastPlayedAt = at(12, 29)
): ListeningRecord => ({
  songId: id,
  song: { id, title: `歌 ${id}`, artist, source: "local" } as ListeningRecord["song"],
  playCount: all,
  totalListenTime: all * 60_000,
  lastPlayedAt,
  weekPlayCount: week,
  monthPlayCount: month,
  lastWeekPlayedAt: lastPlayedAt,
  lastMonthPlayedAt: lastPlayedAt,
});

const source = (
  records: ListeningRecord[],
  stats: Partial<ListeningStats> = {},
  rest: Partial<ReportSource> = {}
): ReportSource => ({
  span: "all",
  now: NOW,
  history: Object.fromEntries(records.map((item) => [item.songId, item])),
  artistPlays: [],
  stats: { ...DEFAULT_STATS, ...stats },
  placeOf: () => undefined,
  ...rest,
});

describe("听歌报告", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  const daily = [
    { date: "2026-11-30", playCount: 4, listenTime: 600 },
    { date: "2026-12-20", playCount: 9, listenTime: 1800 },
    { date: "2026-12-28", playCount: 2, listenTime: 300 },
    { date: "2026-12-29", playCount: 1, listenTime: 60 },
  ];
  const records = [
    record("a", "甲;乙", [10, 3, 1]),
    record("b", "甲", [6, 6, 2], at(12, 28)),
    // 上个月放的，这个月没再放过，计数还停在那时候
    record("c", "Unknown Artist", [30, 20, 5], at(11, 30)),
  ];
  const stats = { dailyPlayData: daily, totalPlayCount: 46, totalListenTime: 2760 };

  it("没放过歌就没有报告", () => {
    expect(buildReport(source([]))).toBeNull();
    expect(
      buildReport(source(records, { ...stats, dailyPlayData: [] }, { span: "week" }))
    ).toBeNull();
  });

  it("三段时间各算各的，过期的周次数和月次数不算进来", () => {
    const build = (span: ReportSource["span"]) => buildReport(source(records, stats, { span }))!;
    const pick = (report: ReturnType<typeof build>) => ({
      plays: report.plays,
      seconds: report.seconds,
      songs: report.songs.map(({ song, plays }) => [song.id, plays]),
      days: report.days.length,
    });
    expect(pick(build("all"))).toEqual({
      plays: 46,
      seconds: 2760,
      songs: [
        ["c", 30],
        ["a", 10],
        ["b", 6],
      ],
      days: 30,
    });
    expect(pick(build("month"))).toEqual({
      plays: 12,
      seconds: 2160,
      songs: [
        ["b", 6],
        ["a", 3],
      ],
      days: 29,
    });
    expect(pick(build("week"))).toEqual({
      plays: 3,
      seconds: 360,
      songs: [
        ["b", 2],
        ["a", 1],
      ],
      days: 2,
    });
    expect(build("month").busiest?.date).toBe("2026-12-20");
    expect(build("week").range).toBe("2026 年 12 月 28 日到 2026 年 12 月 29 日");
  });

  it("合唱的歌每位歌手都算，没写歌手的不当成一位", () => {
    const report = buildReport(source(records, stats))!;
    expect(report.artists).toEqual([
      { name: "甲", plays: 16 },
      { name: "乙", plays: 10 },
    ]);
    // 「全部」优先用单独记的歌手次数
    const counted = buildReport(
      source(records, stats, { artistPlays: [{ artist: "丙", playCount: 80 }] })
    )!;
    expect(counted.artists[0]).toEqual({ name: "丙", plays: 80 });
  });

  it("没有时段记录、有位置的歌太少，就没有这两页", () => {
    const few = buildReport(source(records, stats, { placeOf: () => ({ x: 0, y: 0 }) }))!;
    expect(few.hours).toBeNull();
    expect(few.moods).toBeNull();

    const many = ["1", "2", "3", "4", "5"].map((id) => record(id, "甲", [2, 2, 2]));
    const full = buildReport(
      source(
        many,
        { ...stats, hourlyDistribution: { 9: 1, 22: 8 } },
        { placeOf: (id) => (id === "1" ? { x: 0.9, y: 0.9 } : { x: -0.9, y: -0.9 }) }
      )
    )!;
    expect(full.peakHour).toBe(22);
    expect(full.moodSongs).toBe(5);
    expect(full.moods!.filter((mood) => mood.plays > 0)).toMatchObject([
      { area: { name: "狂欢" }, plays: 2 },
      { area: { name: "深夜" }, plays: 8 },
    ]);
  });

  it("时间和时长说人话，能写成一段文字", () => {
    expect([timeText(20), timeText(600), timeText(3600), timeText(5400)]).toEqual([
      "不到 1 分钟",
      "10 分钟",
      "1 小时",
      "1 小时 30 分钟",
    ]);
    expect([hourText(0), hourText(12), hourText(22)]).toEqual([
      "凌晨 0 点",
      "中午 12 点",
      "晚上 10 点",
    ]);
    const text = reportText(buildReport(source(records, stats))!);
    expect(text).toContain("放了 46 次，听了 46 分钟");
    expect(text).toContain("2. 歌 a，甲、乙，10 次");
    expect(text).not.toContain("false");
  });
});
