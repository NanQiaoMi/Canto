import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MOOD_AREAS } from "@/lib/emotion/moodMap";
import { useEmotionStore } from "@/store/emotionStore";
import { usePlayerStore } from "@/store/playerStore";
import { useToastStore } from "@/store/toastStore";
import type { Song } from "@/types/song";
import { MoodMark } from "./MoodMark";

const song: Song = { id: "a", title: "晴天", artist: "甲", duration: 200, source: "local" };

describe("情绪标记", () => {
  let host: HTMLDivElement;
  let root: Root;
  const pop = () => document.querySelector<HTMLElement>("[data-widget-popover]");
  const areas = () => [...pop()!.querySelectorAll<HTMLButtonElement>("[role=group] button")];
  const placed = () => useEmotionStore.getState().emotionMap.a;
  const press = (el: Element, key: string) =>
    act(async () => {
      el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    });

  beforeEach(async () => {
    localStorage.clear();
    useToastStore.setState({ toasts: [] });
    useEmotionStore.setState({ emotionMap: { b: { x: 1, y: 1, source: "ai" } } });
    usePlayerStore.setState({ currentSong: song });
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => root.render(<MoodMark />));
    await act(async () => host.querySelector("button")!.click());
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    usePlayerStore.setState({ currentSong: null });
  });

  it("九片和情绪矩阵同名；点哪里就放在哪里，能撤销，别的歌不动", async () => {
    expect(areas().map((b) => b.textContent)).toEqual(MOOD_AREAS.map(({ name }) => name));
    const map = pop()!.querySelector("[role=group]")!;
    map.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 200 }) as DOMRect;
    await act(async () => {
      areas()[2].dispatchEvent(
        new MouseEvent("click", { bubbles: true, detail: 1, clientX: 180, clientY: 20 })
      );
    });
    expect(placed()).toMatchObject({ source: "manual" });
    expect(placed().x).toBeCloseTo(0.8);
    expect(placed().y).toBeCloseTo(0.8);
    expect(pop()!.querySelector("h3")!.textContent).toBe("狂欢");
    expect(pop()!.textContent).toContain("自己标的");
    expect(useEmotionStore.getState().emotionMap.b).toBeDefined();

    await act(async () => useToastStore.getState().toasts.at(-1)!.action!.run());
    expect(placed()).toBeUndefined();
  });

  it("方向键在九片里走，到边上停住，不漏给快进快退；回车放在正中", async () => {
    const leaked = vi.fn();
    window.addEventListener("keydown", leaked);
    areas()[0].focus();
    await press(areas()[0], "ArrowLeft");
    expect(document.activeElement).toBe(areas()[0]);
    await press(areas()[0], "ArrowRight");
    await press(areas()[1], "ArrowDown");
    window.removeEventListener("keydown", leaked);
    expect(document.activeElement).toBe(areas()[4]);
    expect(leaked).not.toHaveBeenCalled();
    await act(async () => areas()[4].click());
    expect(placed()).toMatchObject({ x: 0, y: 0 });
  });

  it("焦点跟进弹层；Esc 收起、焦点回到按钮，不漏给「返回首页」", async () => {
    expect(document.activeElement).toBe(pop());
    const leaked = vi.fn();
    window.addEventListener("keydown", leaked);
    await press(pop()!, "Escape");
    window.removeEventListener("keydown", leaked);
    await vi.waitFor(() => expect(pop()).toBeNull());
    expect(document.activeElement).toBe(host.querySelector("button"));
    expect(leaked).not.toHaveBeenCalled();
  });
});
