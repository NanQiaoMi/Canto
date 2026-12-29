import { describe, expect, it } from "vitest";
import type { Song } from "@/types/song";
import { coversOf, posterLayout, songsOfArtist, sortByPlays, type Poster } from "./artistPoster";

const song = (id: string, artist: string, more: Partial<Song> = {}): Song => ({
  id,
  title: `歌${id}`,
  artist,
  duration: 200,
  source: "local",
  ...more,
});
const split = (artist: string) => artist.split(/[;/]/).map((name) => name.trim());

/** 画成一张表：每格是哪张；叠住或出界就报错 */
function gridOf({ tiles, rows }: Poster, columns: number): (string | null)[][] {
  const grid = Array.from({ length: rows }, () => new Array<string | null>(columns).fill(null));
  for (const { id, x, y, size } of tiles) {
    for (let row = y; row < y + size; row += 1) {
      for (let column = x; column < x + size; column += 1) {
        expect(column).toBeLessThan(columns);
        expect(grid[row][column]).toBeNull();
        grid[row][column] = id;
      }
    }
  }
  return grid;
}

const WEIGHTS: Record<string, (index: number) => number> = {
  没放过: () => 0,
  一首特别多: (index) => (index === 0 ? 87 : 1),
  慢慢变少: (index) => Math.max(0, 30 - index * 2),
  几张差不多: (index) => (index * 7) % 5,
};

describe("挑歌", () => {
  it("合唱也算，大小写不同算同一位，名字只对上一半不算", () => {
    const songs = [
      song("1", "Jay Chou"),
      song("2", "费玉清;jay chou"),
      song("3", "Jay Chou Band"),
      song("4", ""),
    ];
    expect(songsOfArtist(" JAY CHOU ", songs, split).map(({ id }) => id)).toEqual(["1", "2"]);
    expect(songsOfArtist("  ", songs, split)).toEqual([]);
  });

  it("放得多的在前，一样多按歌名", () => {
    const plays: Record<string, number> = { b: 5 };
    const songs = [
      song("a", "x", { title: "第10首" }),
      song("b", "x", { title: "晚" }),
      song("c", "x", { title: "第2首" }),
    ];
    expect(sortByPlays(songs, (id) => plays[id] ?? 0).map(({ id }) => id)).toEqual(["b", "c", "a"]);
  });

  it("同一张专辑、同一张封面只算一张，次数加在一起；没封面的歌也给专辑加", () => {
    const plays: Record<string, number> = { a: 1, b: 4, c: 2, d: 3 };
    const songs = [
      song("a", "x", { album: "范特西", cover: "/1.jpg" }),
      song("b", "x", { album: "范特西 ", cover: "" }),
      song("c", "x", { album: "未知专辑", cover: "/2.jpg" }),
      song("d", "x", { album: "未知专辑", cover: "/3.jpg" }),
      song("e", "x", { album: "精选", cover: "/1.jpg" }),
      song("f", "x", { cover: "" }),
    ];
    const covers = coversOf(songs, (id) => plays[id] ?? 0, Boolean);
    expect(covers.map(({ song: { id }, weight }) => [id, weight])).toEqual([
      ["a", 5],
      ["d", 3],
      ["c", 2],
    ]);
  });
});

describe("拼海报", () => {
  it("1 到 40 张都拼得成：不叠、不出界、空的只在右下角，放得多的不比放得少的小", () => {
    for (const columns of [6, 12]) {
      for (const weightOf of Object.values(WEIGHTS)) {
        for (let count = 1; count <= 40; count += 1) {
          const covers = Array.from({ length: count }, (_, index) => ({
            id: `c${index}`,
            weight: weightOf(index),
          }));
          const poster = posterLayout(covers, columns);
          expect(poster.tiles.length + poster.left).toBe(count);
          const grid = gridOf(poster, columns);
          grid.forEach((row, y) =>
            row.forEach((cell, x) => {
              if (cell !== null) return;
              expect(row.slice(x).every((item) => item === null)).toBe(true);
              expect(grid.slice(y).every((item) => item[x] === null)).toBe(true);
            })
          );
          const placed = poster.tiles
            .map(({ id, size }) => ({ size, weight: weightOf(Number(id.slice(1))) }))
            .sort((a, b) => b.weight - a.weight || b.size - a.size);
          placed.slice(1).forEach((tile, index) => {
            expect(tile.size).toBeLessThanOrEqual(placed[index].size);
            if (tile.weight === placed[index].weight) expect(tile.size).toBe(placed[index].size);
          });
        }
      }
    }
  });

  it("次数差得多就分出大小，都没放过就一样大", () => {
    const covers = Array.from({ length: 12 }, (_, index) => ({ id: `${index}`, weight: 0 }));
    expect(new Set(posterLayout(covers, 12).tiles.map(({ size }) => size)).size).toBe(1);
    const loud = covers.map((cover, index) => ({ ...cover, weight: 24 - index * 2 }));
    expect(new Set(posterLayout(loud, 12).tiles.map(({ size }) => size)).size).toBeGreaterThan(1);
    expect(posterLayout(loud, 12)).toEqual(posterLayout(loud, 12));
  });

  it("太多就留下放得最多的，写明剩几张；没有封面是空的", () => {
    const covers = Array.from({ length: 60 }, (_, index) => ({ id: `${index}`, weight: index }));
    const poster = posterLayout(covers, 12);
    expect(poster.left).toBe(20);
    expect(poster.tiles.map(({ id }) => Number(id)).every((id) => id >= 20)).toBe(true);
    expect(posterLayout([], 6)).toEqual({ tiles: [], rows: 0, left: 0 });
  });
});
