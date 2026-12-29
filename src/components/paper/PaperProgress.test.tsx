import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { usePlayerStore } from "@/store/playerStore";
import { PaperProgress } from "./PaperProgress";

describe("PaperProgress 预览", () => {
  let container: HTMLDivElement;
  let root: Root;

  const setUp = async (lyrics?: string) => {
    usePlayerStore.setState({
      currentSong: { id: "s", title: "s", artist: "", duration: 100, source: "local", lyrics },
    });
    await act(async () => root.render(<PaperProgress />));
    const input = container.querySelector("input")!;
    input.getBoundingClientRect = () => new DOMRect(100, 0, 200, 20);
    return input;
  };
  const move = (input: Element, clientX: number, pointerType = "mouse") =>
    act(async () => {
      const event = new MouseEvent("pointermove", { bubbles: true, clientX });
      Object.defineProperty(event, "pointerType", { value: pointerType });
      input.dispatchEvent(event);
    });
  const peek = () => container.querySelector('[data-testid="progress-peek"]')?.textContent;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    usePlayerStore.setState({ currentSong: null });
  });

  it("鼠标停在哪里，就显示那一刻的时间和歌词", async () => {
    const input = await setUp("[00:10.00]第一句\n[00:40.00]第二句");
    await move(input, 200);
    expect(peek()).toContain("0:50");
    expect(peek()).toContain("第二句");
    await move(input, 110);
    expect(peek()).toMatch(/^0?0:05$/);
  });

  it("没有歌词只显示时间；手指划过不显示", async () => {
    const input = await setUp();
    await move(input, 200, "touch");
    expect(peek()).toBeUndefined();
    await move(input, 200);
    expect(peek()).toMatch(/0:50$/);
  });
});
