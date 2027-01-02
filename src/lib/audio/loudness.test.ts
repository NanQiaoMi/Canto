import { expect, it } from "vitest";
import { EVEN_LOUDNESS, levelFor, measureLoudness } from "./loudness";

const RATE = 8000;
const tone = (seconds: number, size: number, hertz = 1000) =>
  Float32Array.from(
    { length: seconds * RATE },
    (_, i) => size * Math.sin((2 * Math.PI * hertz * i) / RATE)
  );
const join = (...parts: Float32Array[]) => Float32Array.from(parts.flatMap((part) => [...part]));

it("和标准一致：两个声道都是 -23 分贝的 1000 赫兹，量出来是 -23", () => {
  const side = tone(4, 10 ** (-23 / 20));
  expect(measureLoudness([side, side], RATE)).toBeCloseTo(-23, 0);
});

it("单声道按两边一起放出来算，和同样的双声道一样响", () => {
  const side = tone(2, 0.2);
  expect(measureLoudness([side], RATE)).toBeCloseTo(measureLoudness([side, side], RATE)!, 5);
});

it("两个声道都算，不只看一边", () => {
  const [quiet, loud] = [tone(2, 0.01), tone(2, 0.5)];
  expect(measureLoudness([quiet, loud], RATE)!).toBeGreaterThan(
    measureLoudness([quiet, quiet], RATE)! + 20
  );
});

it("很长的安静段落不把整首拉低", () => {
  const loud = tone(4, 0.5);
  const mixed = join(loud, new Float32Array(20 * RATE), tone(8, 0.005));
  expect(measureLoudness([mixed, mixed], RATE)!).toBeCloseTo(
    measureLoudness([loud, loud], RATE)!,
    0
  );
});

it("很低的音听不太见，算得轻", () => {
  const [bass, voice] = [tone(3, 0.3, 30), tone(3, 0.3, 1000)];
  expect(measureLoudness([bass], RATE)!).toBeLessThan(measureLoudness([voice], RATE)! - 3);
});

it("没有声音、太短，都量不出来", () => {
  expect(measureLoudness([new Float32Array(RATE)], RATE)).toBeNull();
  expect(measureLoudness([tone(0.2, 0.5)], RATE)).toBeNull();
});

it("响的调低到一样，轻的和没量过的不动", () => {
  expect(levelFor(EVEN_LOUDNESS + 6)).toBeCloseTo(0.5, 2);
  for (const same of [EVEN_LOUDNESS, EVEN_LOUDNESS - 8, null, undefined, NaN])
    expect(levelFor(same)).toBe(1);
});
