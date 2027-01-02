import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { Song } from "@/types/song";
import { useSongSounds } from "./useSongSounds";

vi.mock("@/services/discEngraver", () => ({
  listenForDisc: vi.fn(async () => true),
  peekLoudness: (id: string) => (id === "here" ? new Uint8Array(1024).fill(255) : null),
}));

it("只给真的听到声音的歌，数值压到 0 到 1", async () => {
  let sounds: ReadonlyMap<string, ArrayLike<number>> = new Map();
  const songs = [{ id: "here" }, { id: "online" }] as Song[];
  function Probe() {
    sounds = useSongSounds(songs);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Probe />));
  expect([...sounds.keys()]).toEqual(["here"]);
  expect(sounds.get("here")).toHaveLength(256);
  expect(sounds.get("here")![0]).toBe(1);
  await act(async () => root.unmount());
});
