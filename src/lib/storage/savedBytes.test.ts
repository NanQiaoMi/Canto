import { beforeEach, expect, it } from "vitest";
import { readSavedBytes } from "./savedBytes";

beforeEach(() => localStorage.clear());

it("名字和内容都算；带中文的按两个字节", () => {
  expect(readSavedBytes()).toBe(0);
  localStorage.setItem("ab", "1234");
  expect(readSavedBytes()).toBe(6);
  localStorage.setItem("cd", "歌单a");
  expect(readSavedBytes()).toBe(6 + 2 + 6);
});
