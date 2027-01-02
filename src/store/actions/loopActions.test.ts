import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useABLoopStore } from "@/store/abLoopStore";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import type { Song } from "@/types/song";
import { adjustLoop, currentLoop, jumpTo, keepInLoop, startLoop } from "./loopActions";

const song = { id: "a", title: "甲", artist: "乙", duration: 100, source: "local" } as Song;
const seekTo = vi.fn();
const audioAt = (currentTime: number, playbackRate = 1) =>
  ({ currentTime, playbackRate, paused: false }) as HTMLAudioElement;
const round = () => useABLoopStore.getState().loopCount;

beforeEach(() => {
  vi.useFakeTimers();
  seekTo.mockClear();
  useAudioStore.setState({ seekTo });
  usePlayerStore.setState({ currentSong: song, duration: 100, currentTime: 0 });
  useABLoopStore.setState(useABLoopStore.getInitialState(), true);
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  useAudioStore.setState(useAudioStore.getInitialState(), true);
  usePlayerStore.setState(usePlayerStore.getInitialState(), true);
});

it("从开头放起；两头反着给也行，太短补到一秒，不超出歌的结尾", () => {
  startLoop("a", 30, 10);
  expect(seekTo).toHaveBeenLastCalledWith(10);
  expect(currentLoop()).toEqual({ a: 10, b: 30 });
  startLoop("a", 10, 10.2);
  expect(currentLoop()).toEqual({ a: 10, b: 11 });
  startLoop("a", 90, Infinity);
  expect(currentLoop()!.b).toBeLessThan(100);
  startLoop("别的歌", 1, 5);
  expect(currentLoop()!.a).toBe(90);
});

it("放到结尾准时回到开头并记一遍，倍速也算准", () => {
  startLoop("a", 10, 20);
  const audio = audioAt(15);
  keepInLoop(audio);
  expect(audio.currentTime).toBe(15);
  audio.currentTime = 20.01;
  keepInLoop(audio);
  expect(audio.currentTime).toBe(10);
  expect(round()).toBe(1);

  const fast = audioAt(19.6, 2);
  keepInLoop(fast);
  vi.advanceTimersByTime(150);
  expect(round()).toBe(1);
  fast.currentTime = 20;
  vi.advanceTimersByTime(60);
  expect(fast.currentTime).toBe(10);
  expect(round()).toBe(2);
});

it("换了歌自动取消，不把新歌拉回去", () => {
  startLoop("a", 10, 20);
  usePlayerStore.setState({ currentSong: { ...song, id: "b" } });
  const audio = audioAt(50);
  keepInLoop(audio);
  expect(audio.currentTime).toBe(50);
  expect(useABLoopStore.getState().isEnabled).toBe(false);
});

it("点到这一段后面就不循环了，点里面和前面照旧", () => {
  startLoop("a", 10, 20);
  jumpTo(12);
  jumpTo(3);
  expect(currentLoop()).not.toBeNull();
  jumpTo(20);
  expect(seekTo).toHaveBeenLastCalledWith(20);
  expect(currentLoop()).toBeNull();
});

it("挪两头时，正放着的地方还在里面就不打断", () => {
  startLoop("a", 10, 20);
  usePlayerStore.setState({ currentTime: 15 });
  seekTo.mockClear();
  adjustLoop(12, 20);
  expect(seekTo).not.toHaveBeenCalled();
  adjustLoop(16, 20);
  expect(seekTo).toHaveBeenLastCalledWith(16);
  expect(currentLoop()).toEqual({ a: 16, b: 20 });
});
