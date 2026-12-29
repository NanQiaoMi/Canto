import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getIsoDate } from "@/lib/journal/listeningJournal";
import { useListeningJournalStore } from "./listeningJournalStore";

const KEY = "journal-store-v1";
const journal = () => useListeningJournalStore.getState();

/** 固定时区，CI 在 UTC 上跑也能测出「差 8 小时」。 */
describe.each([
  ["Asia/Shanghai", -480],
  ["America/Los_Angeles", 420],
])("听歌日志按本地日期（%s）", (zone, offset) => {
  beforeEach(() => {
    vi.stubEnv("TZ", zone);
    vi.useFakeTimers();
    localStorage.clear();
    vi.setSystemTime(new Date(2026, 4, 1, 0, 30));
    journal().clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("时区确实生效", () => {
    expect(new Date().getTimezoneOffset()).toBe(offset);
  });

  it("凌晨和深夜听的都记到当天，跨月往前推也对", () => {
    for (const hour of [0, 7, 23]) {
      const playedAt = new Date(2026, 4, 1, hour, 30).getTime();
      vi.setSystemTime(playedAt);
      expect(getIsoDate()).toBe("2026-05-01");
      expect(getIsoDate(-1)).toBe("2026-04-30");
      journal().recordPlay({ songId: `s${hour}`, playedAt, listenSeconds: 60 });
    }
    expect(Object.keys(journal().eventsByDate)).toEqual(["2026-05-01"]);
    expect(journal().days["2026-05-01"].totalMinutes).toBe(3);
  });

  it("凌晨看这一周，最后一天就是今天", () => {
    journal().recordPlay({ songId: "a", playedAt: Date.now(), listenSeconds: 60 });
    const week = journal().getWeek();
    expect(week.map((day) => day.date)).toEqual([
      "2026-04-25",
      "2026-04-26",
      "2026-04-27",
      "2026-04-28",
      "2026-04-29",
      "2026-04-30",
      "2026-05-01",
    ]);
    expect(week[6].totalMinutes).toBe(1);
  });

  it("旧日志原样读出来，记新歌也不动它", async () => {
    const old = {
      days: {
        "2026-04-30": {
          date: "2026-04-30",
          totalMinutes: 5,
          topSongIds: ["old"],
          dominantMood: null,
          note: "昨晚的歌",
        },
      },
      eventsByDate: {
        "2026-04-30": [{ songId: "old", playedAt: Date.now() - 60_000, listenSeconds: 300 }],
      },
      selectedDate: "2026-04-30",
    };
    localStorage.setItem(KEY, JSON.stringify({ state: old, version: 0 }));
    await useListeningJournalStore.persist.rehydrate();
    expect(journal()).toMatchObject(old);

    journal().recordPlay({ songId: "new", playedAt: Date.now(), listenSeconds: 60 });
    expect(journal().days["2026-04-30"]).toEqual(old.days["2026-04-30"]);
    expect(journal().eventsByDate["2026-04-30"]).toEqual(old.eventsByDate["2026-04-30"]);
    expect(journal().days["2026-05-01"].topSongIds).toEqual(["new"]);
  });
});
