import { describe, expect, it } from "vitest";
import type { Song } from "@/types/song";
import { moveSong, placeAfter, sideText, splitSides, tapesText, tapeTime } from "./mixtape";

const tape = (...durations: number[]) =>
  durations.map((duration, i) => ({ id: `s${i}`, title: `歌${i}`, duration }) as Song);
const shape = (durations: number[], minutes = 30) =>
  splitSides(tape(...durations), minutes).map(({ songs }) => songs.map(({ index }) => index));
const min = (value: number) => value * 60;

describe("splitSides", () => {
  it("放不下的那首翻到下一面，顺序不变，后面短的也不往前补", () => {
    const sides = splitSides(tape(min(20), min(15), min(5)), 30);
    expect(sides.map(({ name }) => name)).toEqual(["A", "B"]);
    expect(sides.map(({ songs }) => songs.map(({ index }) => index))).toEqual([[0], [1, 2]]);
    expect(sides[0].left).toBe(min(10));
  });

  it("正好录满不翻面", () => {
    expect(shape([min(10), min(20)])).toEqual([[0, 1]]);
    expect(sideText(splitSides(tape(min(30)), 30)[0])).toBe("用了 30 分，正好录满");
  });

  it("比一面还长的歌自己占一面，写明长出多少", () => {
    const sides = splitSides(tape(60, min(40), 60, 0), 30);
    expect(sides.map(({ songs }) => songs.length)).toEqual([1, 1, 2]);
    expect(sides[1].left).toBe(-min(10));
    expect(sideText(sides[1])).toBe("用了 40 分，比一面长出 10 分");
  });

  it("不知道长度的歌留在原位，只数个数", () => {
    const [side] = splitSides(tape(60, 0, NaN, -5, 30), 30);
    expect(side).toMatchObject({ seconds: 90, unknown: 3, left: min(30) - 90 });
    expect(side.songs).toHaveLength(5);
  });

  it("每面加起来等于全部知道的时长，一首不少", () => {
    const durations = Array.from({ length: 200 }, (_, i) => (i % 9 ? 90 + ((i * 37) % 400) : 0));
    const sides = splitSides(tape(...durations), 45);
    const sum = (list: number[]) => list.reduce((total, value) => total + value, 0);
    expect(sum(sides.map(({ seconds }) => seconds))).toBe(sum(durations));
    expect(sides.flatMap(({ songs }) => songs.map(({ index }) => index))).toEqual(
      durations.map((_, i) => i)
    );
  });

  it("面数过了 Z 接着 AA；没有歌就没有面", () => {
    const sides = splitSides(tape(...Array(28).fill(min(30))), 30);
    expect(sides.slice(25).map(({ name }) => name)).toEqual(["Z", "AA", "AB"]);
    expect(splitSides([], 45)).toEqual([]);
  });
});

describe("moveSong", () => {
  const ids = (songs: Song[]) => songs.map(({ id }) => id).join("");
  it("往前往后都落在说好的位置，不改原来的", () => {
    const songs = tape(1, 2, 3, 4);
    expect(ids(moveSong(songs, 0, 2))).toBe("s1s2s0s3");
    expect(ids(moveSong(songs, 3, 1))).toBe("s0s3s1s2");
    expect(ids(songs)).toBe("s0s1s2s3");
  });
  it("位置不对就原样返回", () => {
    const songs = tape(1, 2);
    for (const [from, to] of [
      [0, 0],
      [-1, 0],
      [0, 2],
      [5, 0],
    ])
      expect(moveSong(songs, from, to)).toBe(songs);
  });
});

it("placeAfter 按挪完以后重新分的面来说", () => {
  const songs = tape(min(20), min(15), min(5));
  // 短的提到前面，A 面就录得下两首
  expect(placeAfter(songs, 2, 1, 30)).toMatchObject({
    side: { left: min(5) },
    text: "A 面第 2 首",
  });
  expect(placeAfter(songs, 0, 2, 30).text).toBe("B 面第 1 首");
});

describe("说法", () => {
  it("时间算到秒，零的那段不写", () => {
    expect([2480, 3600, 3725, 59.6, 0].map(tapeTime)).toEqual([
      "41 分 20 秒",
      "1 小时",
      "1 小时 2 分 5 秒",
      "1 分",
      "0 秒",
    ]);
  });
  it("用掉的和空着的加起来是整面", () => {
    expect(sideText(splitSides(tape(60.5, 60), 30)[0])).toBe("用了 2 分 1 秒，还空 27 分 59 秒");
  });
  it("说几盘", () => {
    expect([1, 2, 4, 5].map(tapesText)).toEqual([
      "一面就够",
      "两面，正好一盘",
      "要翻 4 面，一共 2 盘",
      "要翻 5 面，一共 3 盘，最后一盘只录一面",
    ]);
  });
});
