import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { rememberLoudness } from "@/lib/audio/loudnessBook";
import { levelDeck } from "@/store/actions/loudnessActions";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import type { Song } from "@/types/song";
import { useEvenLoudness } from "./useEvenLoudness";

const mocks = vi.hoisted(() => ({ setLevel: vi.fn(), listen: vi.fn() }));
vi.mock("@/lib/audio/AudioEngine", () => ({
  AudioEngine: { getInstance: () => ({ setLevel: mocks.setLevel }) },
}));
vi.mock("@/services/discEngraver", () => ({ listenForDisc: mocks.listen }));

const audio = {} as HTMLAudioElement;
let root: Root;
function Host() {
  useEvenLoudness();
  return null;
}
const last = () => mocks.setLevel.mock.calls.at(-1)!.slice(1) as [number, number?];
const turn = (isOn: boolean) =>
  act(async () => useAudioStore.getState().setLoudnessNormalization(isOn));
const play = (id: string, source = "local") =>
  act(async () => {
    usePlayerStore.setState({ currentSong: { id, title: id, source } as Song, isPlaying: true });
    levelDeck(audio, id);
  });
const passTime = () => act(async () => vi.advanceTimersByTimeAsync(1300));

beforeEach(async () => {
  vi.useFakeTimers();
  mocks.setLevel.mockClear();
  mocks.listen.mockReset().mockResolvedValue(true);
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Host />));
});
afterEach(async () => {
  await turn(false);
  await act(async () => root.unmount());
  usePlayerStore.setState(usePlayerStore.getInitialState(), true);
  vi.useRealTimers();
});

it("默认关着：音量不动，也不去听", async () => {
  await play("新歌");
  await passTime();
  expect(last()[0]).toBe(1);
  expect(mocks.listen).not.toHaveBeenCalled();
});

it("量过的歌一换上就摆好；关掉慢慢回到原样", async () => {
  rememberLoudness("响", -8);
  await turn(true);
  await play("响");
  expect(last()[0]).toBeCloseTo(0.5, 1);
  expect(last()[1]).toBeUndefined();
  await turn(false);
  expect(last()[0]).toBe(1);
  expect(last()[1]).toBeGreaterThan(0);
});

it("头一回放的先估一个，量好了慢慢挪过去，只听一次", async () => {
  rememberLoudness("平常", -8);
  await turn(true);
  await play("头一回");
  const guess = last()[0];
  expect(guess).toBeLessThan(1);
  mocks.listen.mockImplementation(async () => {
    rememberLoudness("头一回", -14);
    return true;
  });
  await passTime();
  expect(mocks.listen).toHaveBeenCalledExactlyOnceWith("头一回");
  expect(last()).toEqual([1, 3]);
});

it("网上的歌不动；本机的读不出来，也回到原样，再放不再估", async () => {
  rememberLoudness("平常", -8);
  await turn(true);
  await play("网上", "netease");
  expect(last()[0]).toBe(1);
  await play("坏的");
  expect(last()[0]).toBeLessThan(1);
  await passTime();
  expect(last()[0]).toBe(1);
  await play("坏的");
  expect(last()[0]).toBe(1);
});
