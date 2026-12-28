import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";
import {
  addHistoryListenTime,
  peekListeningHistory,
  readListeningHistory,
  recordHistoryPlay,
  recordSeen,
} from "./listeningHistory";

const song = (id: string, artist = `歌手${id}`, album = `专辑${id}`) =>
  ({ id, title: id, artist, album, duration: 200, source: "local", cover: "" }) as Song;
const at = (text: string) => new Date(text).getTime();

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("排行记录", () => {
  it("跨周、跨月后本周和本月从 1 重数，总次数和时长继续累加", () => {
    recordHistoryPlay(song("a"), 5, at("2026-12-25T10:00")); // 周五
    recordHistoryPlay(song("a"), 5, at("2026-12-27T10:00")); // 周日，同一周
    expect(readListeningHistory().a).toMatchObject({ weekPlayCount: 2, monthPlayCount: 2 });
    recordHistoryPlay(song("a"), 5, at("2026-12-28T10:00")); // 周一
    expect(readListeningHistory().a).toMatchObject({ weekPlayCount: 1, monthPlayCount: 3 });
    recordHistoryPlay(song("a"), 5, at("2027-01-01T10:00"));
    addHistoryListenTime("a", 40);
    expect(readListeningHistory().a).toMatchObject({
      playCount: 4,
      weekPlayCount: 2,
      monthPlayCount: 1,
      totalListenTime: 60_000,
    });
  });

  it("沿用原来的数据格式，已有记录原样保留", () => {
    const old = {
      songId: "old",
      song: song("old"),
      playCount: 7,
      totalListenTime: 0,
      lastPlayedAt: at("2026-12-01T10:00"),
      weekPlayCount: 7,
      monthPlayCount: 7,
      lastWeekPlayedAt: 1,
      lastMonthPlayedAt: 1,
    };
    localStorage.setItem("listening_history", JSON.stringify({ old }));
    recordHistoryPlay(song("new"), 5);
    const stored = readListeningHistory();
    expect(stored.old).toEqual(old);
    expect(Object.keys(stored.new).sort()).toEqual(Object.keys(old).sort());
  });

  it("存储写满时保留旧记录，不清空", () => {
    recordHistoryPlay(song("a"), 5);
    const before = localStorage.getItem("listening_history");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    recordHistoryPlay(song("b"), 5);
    expect(localStorage.getItem("listening_history")).toBe(before);
  });

  it("只读快照会跟着新写入更新", () => {
    recordHistoryPlay(song("a"), 5);
    expect(peekListeningHistory().a.playCount).toBe(1);
    expect(peekListeningHistory()).toBe(peekListeningHistory());
    recordHistoryPlay(song("a"), 5);
    expect(peekListeningHistory().a.playCount).toBe(2);
  });
});

describe("听过的歌、歌手、专辑", () => {
  it("超过排行上限 150 首也数得对，重听不重复", () => {
    let counts = recordSeen(song("0"), () => []);
    for (let i = 0; i < 200; i += 1) {
      recordHistoryPlay(song(String(i)), 5, i);
      counts = recordSeen(song(String(i)), () => []);
    }
    expect(Object.keys(readListeningHistory())).toHaveLength(150);
    expect(recordSeen(song("0"), () => [])).toEqual(counts);
    expect(counts).toEqual({ uniqueSongs: 200, uniqueArtists: 200, uniqueAlbums: 200 });
  });

  it("占位的歌手名、专辑名不算数", () => {
    recordSeen(song("a", "未知歌手", "未知专辑"), () => []);
    expect(recordSeen(song("b", "Unknown Artist", "Unknown Album"), () => [])).toEqual({
      uniqueSongs: 2,
      uniqueArtists: 0,
      uniqueAlbums: 0,
    });
  });

  it("第一次用旧排行和日志里的歌补上", () => {
    recordHistoryPlay(song("h"), 5);
    const earlier = vi.fn(() => [song("j", "歌手h"), song("h")]);
    expect(recordSeen(song("n"), earlier)).toEqual({
      uniqueSongs: 3,
      uniqueArtists: 2,
      uniqueAlbums: 3,
    });
    recordSeen(song("n"), earlier);
    expect(earlier).toHaveBeenCalledTimes(1);
  });
});
