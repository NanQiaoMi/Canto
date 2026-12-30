import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";
import { START_POSTER_CONFIG } from "@/utils/posterWorkshop";
import { PosterLyrics } from "./PosterLyrics";
import { PosterStyles } from "./PosterStyles";

vi.mock("@/services/discEngraver", () => ({ engraveDisc: vi.fn(async () => null) }));

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

const boxes = () => [...host.querySelectorAll('[role="checkbox"]')].map((row) => row.textContent);

it("十种样子都用这首歌和选好的句子画，打开时是「纸面」", () => {
  const song = { id: "1", title: "歌名", artist: "歌手", cover: "/a.jpg", audioUrl: "" } as Song;
  const onPick = vi.fn();
  act(() =>
    root.render(
      <PosterStyles song={song} lyric="选好的一句" config={START_POSTER_CONFIG} onPick={onPick} />
    )
  );
  const small = [...host.querySelectorAll("[data-small-poster]")];
  expect(small).toHaveLength(10);
  expect(small.every((poster) => poster.textContent?.includes("选好的一句"))).toBe(true);
  expect(host.querySelector('[aria-pressed="true"]')?.getAttribute("aria-label")).toBe("纸面");
  act(() => host.querySelector<HTMLElement>('[aria-label="极简白"]')?.click());
  expect(onPick).toHaveBeenCalledWith("minimal");
});

it("作词作曲收在最后，点开才列出来；已经选了的不藏", () => {
  const lines = ["作词：某人", "作曲：某人", "第一句", "第二句"];
  const show = (picked: string[]) =>
    act(() =>
      root.render(<PosterLyrics lines={lines} picked={picked} max={5} onToggle={() => {}} />)
    );
  show([]);
  expect(boxes()).toEqual(["第一句", "第二句"]);
  act(() => host.querySelector<HTMLElement>("[aria-expanded]")?.click());
  expect(boxes()).toEqual(["第一句", "第二句", "作词：某人", "作曲：某人"]);
  act(() => host.querySelector<HTMLElement>("[aria-expanded]")?.click());
  show(["作曲：某人"]);
  expect(boxes()).toHaveLength(4);
});
