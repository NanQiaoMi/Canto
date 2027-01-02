import { beforeEach, describe, expect, it } from "vitest";
import { lyricFontClass } from "@/lib/lyrics/lyricLayout";
import { useLyricSettingsStore } from "./lyricSettingsStore";

const KEY = "lyric-settings-storage";
const restore = async (state: object, version: number) => {
  localStorage.setItem(KEY, JSON.stringify({ state, version }));
  await useLyricSettingsStore.persist.rehydrate();
  return useLyricSettingsStore.getState();
};

describe("lyric font setting", () => {
  beforeEach(() => {
    localStorage.clear();
    useLyricSettingsStore.getState().resetSettings();
  });

  it("maps every option to its own font", () => {
    const classes = (["sans-serif", "serif", "cursive"] as const).map(lyricFontClass);
    expect(new Set(classes).size).toBe(3);
  });

  it("keeps the serif look of old saved settings and everything else in them", async () => {
    const state = await restore({ fontFamily: "sans-serif", fontSize: 20 }, 0);
    expect(state.fontFamily).toBe("serif");
    expect(state.fontSize).toBe(20);
    expect((await restore({ fontFamily: "cursive" }, 0)).fontFamily).toBe("cursive");
  });

  it("respects sans-serif once it is chosen in the new version", async () => {
    expect((await restore({ fontFamily: "sans-serif" }, 1)).fontFamily).toBe("sans-serif");
  });
});
