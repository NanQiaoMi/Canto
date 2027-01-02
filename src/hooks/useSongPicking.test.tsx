import React, { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import type { Song } from "@/types/song";
import { useSongPicking } from "./useSongPicking";

const songs = ["a", "b", "c", "d"].map(
  (id): Song => ({ id, title: id, artist: "", duration: 0, source: "qq" })
);
const probe = { current: null as ReturnType<typeof useSongPicking> | null };
function Probe({ onRender }: { onRender: (now: ReturnType<typeof useSongPicking>) => void }) {
  const now = useSongPicking(songs);
  useEffect(() => onRender(now));
  return null;
}

it("picks one, then a range with Shift, even when both clicks land in one frame", async () => {
  const root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Probe onRender={(now) => void (probe.current = now)} />));
  await act(async () => probe.current!.start());
  await act(async () => {
    probe.current!.pick(songs[1]);
    probe.current!.pick(songs[3], true);
  });
  expect(probe.current!.pickedSongs.map(({ id }) => id)).toEqual(["b", "c", "d"]);
  await act(async () => probe.current!.pick(songs[2]));
  expect(probe.current!.pickedSongs.map(({ id }) => id)).toEqual(["b", "d"]);
  await act(async () => probe.current!.pickAll());
  expect(probe.current!.isAll).toBe(true);
  await act(async () => probe.current!.stop());
  expect(probe.current!.picked).toBeNull();
  await act(async () => root.unmount());
});
