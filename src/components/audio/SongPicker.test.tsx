import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";
import { SongPicker } from "./SongPicker";

const songs: Song[] = Array.from({ length: 5 }, (_, i) => ({
  id: `s${i}`,
  title: i === 4 ? "晚风" : `第 ${i} 首`,
  artist: "林",
  duration: 100,
  source: "local",
  format: "wav",
  fileSize: 20 * 1024 * 1024,
}));

describe("SongPicker", () => {
  let container: HTMLDivElement;
  let root: Root;
  let picked: ReadonlySet<string>;

  function Host() {
    const [value, setValue] = useState<ReadonlySet<string>>(new Set());
    picked = value;
    return <SongPicker songs={songs} picked={value} onPick={setValue} />;
  }
  const row = (index: number) => container.querySelector(`[data-pick-index="${index}"]`)!;
  const click = (target: Element, shiftKey = false) =>
    act(async () => {
      target.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey }));
    });
  const search = (value: string) =>
    act(async () => {
      const input = container.querySelector("input")!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

  beforeEach(async () => {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(500);
    container = document.body.appendChild(document.createElement("div"));
    root = createRoot(container);
    await act(async () => root.render(<Host />));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  it("shows format and size, and picks a whole stretch with Shift", async () => {
    expect(row(0).textContent).toContain("WAV 20 MB");
    await click(row(1));
    await click(row(3), true);
    expect([...picked]).toEqual(["s1", "s2", "s3"]);
    await click(row(2), true);
    expect([...picked]).toEqual(["s1"]);
  });

  it("searches, keeps what was picked, and clears the search with Escape first", async () => {
    await click(row(0));
    await search("晚风");
    expect(container.querySelectorAll("[data-pick-index]")).toHaveLength(1);
    const all = [...container.querySelectorAll("button")].find((b) => b.textContent === "全选")!;
    await click(all);
    expect([...picked]).toEqual(["s0", "s4"]);

    const closePanel = vi.fn();
    window.addEventListener("keydown", closePanel);
    const input = container.querySelector("input")!;
    const escape = () =>
      act(async () => {
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      });
    await escape();
    expect(input.value).toBe("");
    expect(closePanel).not.toHaveBeenCalled();
    await escape();
    expect(closePanel).toHaveBeenCalledTimes(1);
    window.removeEventListener("keydown", closePanel);
  });
});
