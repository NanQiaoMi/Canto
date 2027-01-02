import { describe, expect, it } from "vitest";
import { buildStretches, buildTimeline, dayFraction, dayName, gapText } from "./dayTimeline";

const at = (hour: number, minute = 0, day = 20) => new Date(2026, 4, day, hour, minute).getTime();
const event = (songId: string, playedAt: number, listenSeconds = 200) => ({
  songId,
  playedAt,
  listenSeconds,
});

describe("听歌时间线", () => {
  it("把日志和最近放过的合成一天，同一次播放只算一遍", () => {
    const { days } = buildTimeline({ "2026-05-20": [event("b", at(10)), event("a", at(9))] }, [
      { id: "a", playedAt: at(9) - 3000 },
      { id: "c", playedAt: at(12) },
    ]);
    expect(days["2026-05-20"].map(({ songId, seconds }) => [songId, seconds])).toEqual([
      ["a", 200],
      ["b", 200],
      ["c", null],
    ]);
  });

  it("没有时间的旧记录单独放，不编时间", () => {
    const { days, untimed } = buildTimeline(
      { "2026-05-20": [event("a", Number.NaN), event("b", undefined as unknown as number)] },
      [{ id: "c", playedAt: 0 }]
    );
    expect(days).toEqual({});
    expect(untimed).toEqual(["a", "b", "c"]);
  });

  it("隔了二十分钟就断开", () => {
    const stretches = buildStretches([
      { songId: "a", at: at(9), seconds: 240 },
      { songId: "b", at: at(9, 4), seconds: 240 },
      { songId: "c", at: at(9, 40), seconds: null },
    ]);
    expect(stretches.map(({ plays }) => plays.length)).toEqual([2, 1]);
    expect(stretches[0]).toMatchObject({ start: at(9), end: at(9, 8), seconds: 480 });
  });

  it("时间和日子写成人话", () => {
    expect(dayFraction(at(18))).toBe(0.75);
    expect(gapText(200 * 60_000)).toBe("隔了 3 小时 20 分");
    expect(dayName("2026-05-20", new Date(2026, 5, 1))).toBe("5月20日 星期三");
    expect(dayName("2025-05-20", new Date(2026, 5, 1))).toBe("2025年5月20日 星期二");
  });
});
