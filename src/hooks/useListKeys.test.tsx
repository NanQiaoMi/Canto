import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { playbackCommands } from "@/domain/playback/playbackCommands";
import { useListKeys } from "./useListKeys";

function Lists({ space }: { space?: boolean }) {
  useListKeys(space);
  return (
    <>
      <div data-list-row>
        <button type="button">外面</button>
      </div>
      <div role="dialog" tabIndex={-1}>
        <input type="text" aria-label="筛选" />
        <input type="range" aria-label="音量" />
        {["甲", "乙", "丙"].map((name) => (
          <div key={name} data-list-row>
            <button type="button">{`选 ${name}`}</button>
            <button type="button" data-row-main>
              {name}
            </button>
          </div>
        ))}
      </div>
      <ul data-list-wall data-list style={{ "--columns": 2 } as React.CSSProperties}>
        {["1", "2", "3", "4"].map((name) => (
          <li key={name}>
            <button type="button" data-list-row data-row-main>
              {name}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

describe("useListKeys", () => {
  let host: HTMLElement;
  let root: Root;
  const outside = vi.fn();

  const render = async (space?: boolean) => act(async () => root.render(<Lists space={space} />));
  const button = (name: string) =>
    [...host.querySelectorAll("button")].find((item) => item.textContent === name)!;
  const press = (key: string, init: KeyboardEventInit = {}) =>
    document.activeElement!.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init })
    );
  const focused = () => document.activeElement?.textContent;

  beforeEach(() => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    window.addEventListener("keydown", outside);
  });
  afterEach(async () => {
    window.removeEventListener("keydown", outside);
    await act(async () => root.unmount());
    host.remove();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("上下键在同一个面板里走，到头停住，也不会同时调音量", async () => {
    await render();
    button("甲").focus();
    press("ArrowDown");
    expect(focused()).toBe("乙");
    press("ArrowDown");
    press("ArrowDown");
    expect(focused()).toBe("丙");
    for (let i = 0; i < 4; i += 1) press("ArrowUp");
    expect(focused()).toBe("甲");
    expect(outside).not.toHaveBeenCalled();
  });

  it("从搜索框和刚打开的面板都能往下走进列表", async () => {
    await render();
    host.querySelector<HTMLElement>('[aria-label="筛选"]')!.focus();
    press("ArrowDown");
    expect(focused()).toBe("甲");
    host.querySelector<HTMLElement>('[role="dialog"]')!.focus();
    press("ArrowDown");
    expect(focused()).toBe("甲");
  });

  it("滑块、组合键和列表外面照旧交给别人", async () => {
    await render();
    host.querySelector<HTMLElement>('[aria-label="音量"]')!.focus();
    press("ArrowUp");
    button("甲").focus();
    press("ArrowDown", { shiftKey: true });
    press("ArrowRight");
    press(" ");
    expect(outside).toHaveBeenCalledTimes(4);
    expect(focused()).toBe("甲");
  });

  it("唱片墙按列数上下走，左右走一张", async () => {
    await render();
    button("1").focus();
    press("ArrowDown");
    expect(focused()).toBe("3");
    press("ArrowRight");
    expect(focused()).toBe("4");
    press("ArrowUp");
    expect(focused()).toBe("2");
  });

  it("曲库页里空格是播放暂停，不会去点那首歌", async () => {
    const toggle = vi
      .spyOn(playbackCommands, "togglePlayback")
      .mockReturnValue({ changed: true, isPlaying: true });
    await render(true);
    button("甲").focus();
    expect(press(" ")).toBe(false);
    expect(toggle).toHaveBeenCalledTimes(1);
    button("选 甲").focus();
    expect(press(" ")).toBe(true);
    expect(toggle).toHaveBeenCalledTimes(1);
  });
});
