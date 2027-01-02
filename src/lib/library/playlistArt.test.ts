import { describe, expect, it } from "vitest";
import {
  artKindOf,
  drawnSongs,
  drawPlaylistArt,
  toArtCover,
  type ArtSong,
  type PlaylistArtKind,
} from "./playlistArt";

const KINDS: PlaylistArtKind[] = ["stripes", "lines", "type"];
const song = (i: number, more: Partial<ArtSong> = {}): ArtSong => ({
  title: `歌 ${i}`,
  artist: `人 ${i % 7}`,
  duration: 120 + ((i * 37) % 200),
  color: `rgb(${i % 256}, 120, 80)`,
  ...more,
});
const songs = (count: number, more?: Partial<ArtSong>) =>
  Array.from({ length: count }, (_, i) => song(i, more));
const draw = (kind: PlaylistArtKind, list: ArtSong[], title = "夜里开车") =>
  drawPlaylistArt(kind, { title, songs: list, field: "rgb(217, 119, 87)" });
const parse = (svg: string) => {
  const root = new DOMParser().parseFromString(svg, "image/svg+xml");
  expect(root.querySelector("parsererror")).toBeNull();
  return root.documentElement;
};
const NAMES = [
  "",
  "   ",
  "\u0301",
  "夜",
  "&".repeat(4000),
  "很长的歌单名字".repeat(500),
  "Supercalifragilisticexpialidocious".repeat(40),
  "👨‍👩‍👧‍👦".repeat(300),
  "Z\u0301\u0302\u0303".repeat(900),
  "</text><script>\"'&",
  "坏字\ud800\u0000\u0007尾\uffff",
  'data-canto-art="lines"',
];

describe("歌单封面", () => {
  it("多少首、什么名字都在 10 KB 以内，是能打开的 SVG", () => {
    for (const kind of KINDS) {
      for (const count of [0, 1, 2, 3, 4, 5, 6, 8, 10, 11, 15, 32, 60, 61, 3000]) {
        const svg = draw(kind, songs(count));
        parse(svg);
        expect(toArtCover(svg).length, `${kind} ${count}`).toBeLessThan(10_000);
        expect(svg).not.toMatch(/NaN|Infinity|undefined|[gG]radient/);
      }
      for (const name of NAMES) {
        const svg = draw(kind, songs(9, { title: name, artist: name }), name);
        const cover = toArtCover(svg);
        expect(parse(svg).querySelector("script")).toBeNull();
        expect(cover.length, `${kind} ${name.slice(0, 8)}`).toBeLessThan(10_000);
        expect(artKindOf(cover)).toBe(kind);
      }
    }
  });

  it("随手乱跳的响度也在 10 KB 以内", () => {
    for (const count of [1, 5, 10, 32]) {
      const loudness = Float32Array.from({ length: 900 }, (_, i) => (i * 7919) % 2);
      const cover = toArtCover(draw("lines", songs(count, { loudness })));
      expect(cover.length).toBeLessThan(10_000);
    }
  });

  it("同样的内容画出来一模一样", () => {
    for (const kind of KINDS) expect(draw(kind, songs(20))).toBe(draw(kind, songs(20)));
  });

  it("认得出是哪一种，别的封面不认", () => {
    for (const kind of KINDS) {
      const cover = toArtCover(draw(kind, []));
      expect(cover.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
      expect(decodeURIComponent(cover)).toContain(`data-canto-art="${kind}"`);
      expect(cover).not.toMatch(/['"()\s]/);
    }
    for (const other of [undefined, "", "/default-cover.svg", "data:image/svg+xml,%3Csvg%3E"])
      expect(artKindOf(other)).toBeNull();
  });
});

describe("色带", () => {
  const strips = (list: ArtSong[]) =>
    [...parse(draw("stripes", list)).querySelectorAll("path")].slice(1).map((path) => ({
      color: path.getAttribute("fill"),
      width: Number(/h([\d.]+)/.exec(path.getAttribute("d")!)![1]),
    }));

  it("一首一条，宽窄按歌长，不知道的按平均", () => {
    const [short, long, unknown] = strips([
      song(0, { duration: 100 }),
      song(1, { duration: 300 }),
      song(2, { duration: 0 }),
    ]);
    expect((long.width + 5) / (short.width + 5)).toBeCloseTo(3, 1);
    expect(unknown.width).toBeCloseTo(200, 0);
  });

  it("颜色写成十六进制，不认识的用陶土橙", () => {
    const list = ["rgb(1, 20, 255)", "#ABCDEF", '"/><script>', "rgb(999, 0, 0)"];
    expect(strips(list.map((color, i) => song(i, { color }))).map(({ color }) => color)).toEqual([
      "#0114ff",
      "#ABCDEF",
      "#d97757",
      "#d97757",
    ]);
  });

  it("太多就并成一条，用最长那首的颜色", () => {
    const list = songs(600, { duration: 100, color: "#111111" });
    list[4] = song(4, { duration: 500, color: "#222222" });
    expect(strips(list)).toHaveLength(60);
    expect(strips(list)[0].color).toBe("#222222");
    expect(drawnSongs("stripes", list)[0]).toBe(4);
  });
});

describe("刻线", () => {
  it("换了歌名就换一种起伏，给了响度就照响度画", () => {
    const plain = draw("lines", [song(1)]);
    expect(draw("lines", [song(2)])).not.toBe(plain);
    const loudness = [0, 0, 1, 1, 0.2, 0];
    const heard = draw("lines", [song(1, { loudness })]);
    expect(heard).not.toBe(plain);
    expect(draw("lines", [song(2, { loudness })])).toBe(heard);
  });

  it("歌太多就均匀挑着画", () => {
    expect(drawnSongs("lines", songs(5))).toEqual([0, 1, 2, 3, 4]);
    const some = drawnSongs("lines", songs(3000));
    expect(some).toHaveLength(32);
    expect(new Set(some).size).toBe(32);
    expect(drawnSongs("lines", [])).toEqual([]);
  });
});

describe("大字", () => {
  const rows = (title: string) =>
    [...parse(draw("type", [], title)).querySelectorAll("text")].map((row) => ({
      text: row.textContent!,
      size: Number(row.getAttribute("font-size")),
      y: Number(row.getAttribute("y")),
    }));

  it("一个字占满，字越多越小，都在画面里", () => {
    expect(rows("夜")[0].size).toBeGreaterThan(500);
    for (const title of ["夜晚", "Jazz", "周末 Chill 一下", "很长".repeat(20), "a b ".repeat(20)]) {
      for (const { size, y } of rows(title)) {
        expect(y - size * 0.85).toBeGreaterThan(-20);
        expect(y).toBeLessThan(590);
      }
    }
  });

  it("英文按词断行，一个字也不丢", () => {
    expect(rows("Road Trip").map(({ text }) => text)).toEqual(["Road", "Trip"]);
    const long = "Songs to Listen to While Driving";
    expect(
      rows(long)
        .map(({ text }) => text)
        .join(" ")
    ).toBe(long);
    expect(
      rows("深夜一个人开车")
        .map(({ text }) => text)
        .join("")
    ).toBe("深夜一个人开车");
  });

  it("太长的名字截断并加省略号", () => {
    expect(rows("字".repeat(80)).at(-1)!.text.endsWith("…")).toBe(true);
  });
});
