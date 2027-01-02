import { expect, it } from "vitest";
import { isCreditLine } from "./creditLines";

it.each([
  "作词：某人",
  "作词：某人 作曲：某人",
  "编曲 : 某人",
  "混音工程师：某人",
  "Composed by: Someone",
])("%s 是署名", (line) => expect(isCreditLine(line)).toBe(true));

it.each(["第一句歌词", "这首歌我唱给你听", "Music is my life", "她说：晚安"])("%s 是歌词", (line) =>
  expect(isCreditLine(line)).toBe(false)
);
