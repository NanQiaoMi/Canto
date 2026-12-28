import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { useBilingualLyricParser } from "./useBilingualLyricParser";

function parse(original: string, translation?: string) {
  const result: ReturnType<typeof useBilingualLyricParser>[] = [];
  function Probe() {
    result.push(useBilingualLyricParser(original, translation));
    return null;
  }
  renderToString(<Probe />);
  return result[0];
}

describe("useBilingualLyricParser", () => {
  it("keeps both languages when one LRC repeats the same timestamps", () => {
    const { lyrics, hasTranslation } = parse(
      "[00:01.00]Ducada\n[00:03.00]Na vibe\n[00:01.00]轰油门\n[00:03.00]飙升的畅快"
    );
    expect(lyrics.merged).toEqual([
      { time: 1, original: "Ducada", translation: "轰油门" },
      { time: 3, original: "Na vibe", translation: "飙升的畅快" },
    ]);
    expect(hasTranslation).toBe(true);
  });

  it("joins a stray shared timestamp instead of treating it as a translation", () => {
    const { lyrics, hasTranslation } = parse(
      "[00:00.00]作词：甲\n[00:00.00]作曲：乙\n[00:05.00]一\n[00:06.00]二\n[00:07.00]三"
    );
    expect(lyrics.merged[0]).toEqual({ time: 0, original: "作词：甲 作曲：乙" });
    expect(hasTranslation).toBe(false);
  });

  it("prefers a separate translation source", () => {
    const { lyrics } = parse("[00:01.00]One\n[00:02.00]Two", "[00:01.00]一");
    expect(lyrics.merged).toEqual([
      { time: 1, original: "One", translation: "一" },
      { time: 2, original: "Two" },
    ]);
  });
});
