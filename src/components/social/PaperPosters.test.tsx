import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_POSTER_CONFIG,
  applyPosterPreset,
  getPosterQualityChecks,
  withTemplate,
} from "@/utils/posterWorkshop";
import type { Song } from "@/types/song";
import { parseLyrics, PosterPreview } from "./PosterTemplates";
import { fitText } from "./posterStyle";

vi.mock("@/services/discEngraver", () => ({ engraveDisc: vi.fn(async () => null) }));

const song = { id: "1", title: "歌名", artist: "歌手", cover: "/a.jpg", audioUrl: "" } as Song;
const draw = (template: "paper" | "disc", lyric?: string, cover = song.cover) =>
  renderToStaticMarkup(
    <PosterPreview
      song={{ ...song, cover }}
      lyric={lyric}
      config={withTemplate(DEFAULT_POSTER_CONFIG, template)}
      posterRef={{ current: null }}
      renderHeight={1000}
    />
  );

describe("纸面和刻纹唱片", () => {
  it("纸面放封面，刻纹唱片放刻出来的一张", () => {
    expect(draw("paper", "一句歌词")).toContain('src="/a.jpg"');
    expect(draw("paper", "一句歌词")).not.toContain("data-poster-disc");
    expect(draw("disc", "一句歌词")).toMatch(/data-poster-disc[^>]*max-width:none/);
    expect(draw("paper", "一句歌词", "/default-cover.png")).toContain("data-poster-disc");
  });

  it("没选歌词时歌名放大当主角，只出现一次", () => {
    expect(draw("paper").split("歌名")).toHaveLength(2);
    expect(draw("paper", "一句歌词")).toContain("歌名");
  });

  it("换过来时跟着新样子走，自己改过的留着，换回去还是原来的", () => {
    const mine = { ...DEFAULT_POSTER_CONFIG, lyricAlignment: "right" as const };
    const paper = withTemplate(mine, "paper");
    expect(paper).toMatchObject({ textEffect: "none", showQRCode: false, lyricAlignment: "right" });
    expect(withTemplate(paper, "disc")).toEqual({ ...paper, template: "disc" });
    expect(withTemplate(paper, "apple")).toEqual(mine);
    expect(applyPosterPreset(paper, "story")).toMatchObject({
      template: "apple",
      textEffect: "shadow",
      coverRadius: DEFAULT_POSTER_CONFIG.coverRadius,
    });
    const checks = getPosterQualityChecks({
      config: paper,
      resolution: 2,
      lyricLineCount: 1,
      hasCover: true,
    });
    expect(checks.every((check) => check.passed)).toBe(true);
  });

  it("字太多就缩小到放得下", () => {
    const box = { width: 688, height: 300, lineHeight: 1.3, wish: 76 };
    expect(fitText("短短一句", box)).toBe(76);
    const size = fitText(Array(10).fill("这一句歌词有十几个字这么长").join("\n"), box);
    expect(size).toBeLessThan(26);
    expect(size * 1.3 * 10).toBeLessThanOrEqual(300);
  });
});

it("标签和洛雪音乐附的编码数据不当成歌词", () => {
  const raw =
    "[ti:歌名]\n[ar:歌手]\n[00:01.00]第一句\n[00:02.00][00:09.00]第二句\n[awlrc:lrc:WzAwOjAw]";
  expect(parseLyrics(raw)).toEqual(["第一句", "第二句"]);
});
