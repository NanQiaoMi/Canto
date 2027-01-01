import { expect, it } from "vitest";
import { longUnheard } from "./longUnheard";

const DAY = 24 * 60 * 60_000;
const NOW = 1000 * DAY;
const song = (id: string) => ({
  id,
  title: id,
  artist: "甲",
  duration: 200,
  source: "local" as const,
});
const heard = (playCount: number, days: number) => ({ playCount, lastPlayedAt: NOW - days * DAY });

it("只列放过、隔了一个月以上、还在曲库里的；放得多的在前，一样多先看久的", () => {
  const library = ["没放过", "昨天", "差一天", "一次久", "一次更久", "常放"].map(song);
  const records = {
    昨天: heard(9, 1),
    差一天: heard(9, 29),
    一次久: heard(1, 40),
    一次更久: heard(1, 400),
    常放: heard(5, 90),
    不在曲库: heard(20, 90),
  };
  const found = longUnheard(library, records, NOW, 6);
  expect(found.map(({ song, ago }) => [song.id, ago])).toEqual([
    ["常放", "3 个月"],
    ["一次更久", "1 年"],
    ["一次久", "40 天"],
  ]);
  expect(longUnheard(library, records, NOW, 1)).toHaveLength(1);
});
