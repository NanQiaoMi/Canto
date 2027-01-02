/**
 * 「调画面」里摆出来的每一项，都得真的改变画面。
 * 同一段音乐画两遍，只差这一项；两遍落笔完全一样，就说明画面根本没读它。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_EFFECT_SETTINGS } from "@/lib/visualization/effectDefaults";
import {
  EFFECTS,
  EFFECT_CONTROLS,
  type NumericEffectSettings,
  type VisualizationEffect,
} from "@/lib/visualization/effects";
import { createEmptyEffectRefs } from "@/runtime/effectPlugin";
import type { Song } from "@/types/song";
import type { EffectContext } from "./types";

const playing = vi.hoisted(() => ({
  currentSong: null as Song | null,
  currentTime: 0,
  duration: 60,
  isPlaying: true,
  isLoading: false,
  playbackRate: 1,
}));
vi.mock("@/store/audioStore", () => ({ useAudioStore: { getState: () => playing } }));
vi.mock("@/store/playerStore", () => ({ usePlayerStore: { getState: () => playing } }));

/** 画法里有攒在模块里的光斑、星点，每一遍都重新加载，两遍才从同一处开始 */
async function loadDraw(id: VisualizationEffect): Promise<(frame: EffectContext) => void> {
  vi.resetModules();
  const effects: Record<string, unknown> = await import("./index");
  return effects[`draw${id[0].toUpperCase()}${id.slice(1)}`] as (frame: EffectContext) => void;
}

/** 落笔记录压成一个数，免得攒下几十万条 */
let ink = 0;
const note = (text: string) => {
  for (let i = 0; i < text.length; i += 1) ink = (Math.imul(ink, 31) + text.charCodeAt(i)) | 0;
};

function recordingContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const values = new Map<PropertyKey, unknown>([["canvas", canvas]]);
  const gradient = (name: string, args: unknown[]) => {
    note(name + args.join());
    return { addColorStop: (at: number, color: string) => note(at + color) };
  };
  return new Proxy({} as CanvasRenderingContext2D, {
    get(_target, key) {
      if (values.has(key)) return values.get(key);
      const name = String(key);
      if (name.endsWith("Gradient")) return (...args: unknown[]) => gradient(name, args);
      if (name === "measureText") {
        return (text: string) => ({ width: text.length * 20, actualBoundingBoxAscent: 16 });
      }
      if (name === "getImageData" || name === "createImageData") {
        return (...args: number[]) => {
          const [w, h] = args.slice(-2);
          return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
        };
      }
      return (...args: unknown[]) => note(name + args.join());
    },
    set(_target, key, value) {
      values.set(key, value);
      note(`${String(key)}=${String(value)}`);
      return true;
    },
  });
}

let seed = 1;
beforeEach(() => {
  vi.stubGlobal(
    "Path2D",
    class {
      constructor(shape = "") {
        note(String(shape));
        return new Proxy(this, {
          get:
            (_path, name) =>
            (...args: unknown[]) =>
              note(String(name) + args.join()),
        });
      }
    }
  );
  playing.currentSong = {
    id: "s",
    title: "夜里的唱片",
    artist: "Canto",
    lyrics: "[00:00.00]把灯关小一点\n[00:05.00]唱片还在转",
  } as Song;
  // 有的画面会把此刻的时间写成字
  vi.spyOn(Date, "now").mockReturnValue(0);
  vi.spyOn(Math, "random").mockImplementation(() => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  });
  const contexts = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (
    this: HTMLCanvasElement
  ) {
    const context = contexts.get(this) ?? recordingContext(this);
    contexts.set(this, context);
    return context as never;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function paint(
  effect: VisualizationEffect,
  settings: NumericEffectSettings
): Promise<number> {
  const draw = await loadDraw(effect);
  seed = 1;
  ink = 0;
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 500;
  const refs = createEmptyEffectRefs();
  for (let frame = 0; frame < 26; frame += 1) {
    const time = 4000 + frame * 220;
    playing.currentTime = time / 1000;
    // 一下响一下轻，水波这类跟着鼓点出来的东西才会出现；最后一段一直很响
    const data = new Uint8Array(128).fill(frame > 16 ? 255 : frame % 4 === 3 ? 90 : 240);
    draw({
      ctx: canvas.getContext("2d") as CanvasRenderingContext2D,
      width: 800,
      height: 500,
      data,
      params: { ...DEFAULT_EFFECT_SETTINGS[effect], ...settings },
      time,
      musicTime: time / 1000,
      refs,
      theme: { primary: 210, secondary: 250, accent: 30 },
      utils: { getThemeBaseHue: () => 210 },
    });
  }
  return ink;
}

describe.each(EFFECTS)("$name", ({ id }) => {
  // 柔化是画布外面的滤镜，在 VisualizationView 的测试里管
  const controls = EFFECT_CONTROLS[id].filter((control) => control.key !== "blurIntensity");

  it.each(controls)("$label 会改变画面", async (control) => {
    const ends =
      "choices" in control ? control.choices.map((_, i) => i) : [control.min, control.max];
    const inks = new Set<number>();
    for (const value of ends) inks.add(await paint(id, { [control.key]: value }));
    expect(inks.size).toBe(ends.length);
  });

  it("同样的设置画两遍是一样的，上面的比较才算数", async () => {
    expect(await paint(id, {})).toBe(await paint(id, {}));
  });
});
