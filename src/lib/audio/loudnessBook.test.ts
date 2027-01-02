import { afterEach, beforeEach, expect, it, vi } from "vitest";

const load = () => import("./loudnessBook");

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
});
afterEach(() => vi.restoreAllMocks());

it("记下来，重新打开还在，并告诉在听的地方", async () => {
  const first = await load();
  expect(first.loudnessOfSong("a")).toBeNull();
  first.rememberLoudness("a", -7.123);
  expect(first.latestLoudness.get()).toEqual({ songId: "a", loudness: -7.1 });
  vi.resetModules();
  expect((await load()).loudnessOfSong("a")).toBe(-7.1);
});

it("存坏了、存不下都不出错", async () => {
  localStorage.setItem("canto_song_loudness", '{"a":"很响","b":-9}');
  const book = await load();
  expect(book.loudnessOfSong("a")).toBeNull();
  expect(book.loudnessOfSong("b")).toBe(-9);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("满了");
  });
  book.rememberLoudness("c", -5);
  expect(book.loudnessOfSong("c")).toBe(-5);
});

it("平常有多响：取中间那首，不被一首特别响的带偏", async () => {
  const { typicalLoudness, rememberLoudness } = await load();
  expect(typicalLoudness()).toBeNull();
  for (const [id, loudness] of Object.entries({ a: -12, b: -8, c: -1 }))
    rememberLoudness(id, loudness);
  expect(typicalLoudness()).toBe(-8);
});
