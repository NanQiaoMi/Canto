import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const disc = vi.hoisted(() => ({ render: vi.fn() }));
vi.mock("@/components/paper/EngravedDisc", () => ({
  EngravedDisc: ({ song }: { song: { id: string } }) => {
    disc.render();
    return <i data-disc={song.id} />;
  },
}));

import { usePlayerStore } from "@/store/playerStore";
import { RecordClock } from "./RecordClock";

let host: HTMLDivElement;
let opener: HTMLButtonElement;
let root: Root;
let isHidden: boolean;
const onClose = vi.fn();
const render = (isOpen = true) =>
  act(async () => root.render(<RecordClock isOpen={isOpen} onClose={onClose} />));
const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));
const dialog = () => host.querySelector<HTMLElement>('[role="dialog"]')!;
const hand = (name: string) => host.querySelector<HTMLElement>(`[data-hand="${name}"]`)!;
const angle = (name: string) => Number(/rotate\((.+)deg\)/.exec(hand(name).style.transform)![1]);
const spoken = () => host.querySelector("#record-clock-time")!.textContent;
const status = () => host.querySelector('[role="status"]')!.textContent;
const setHidden = (next: boolean) =>
  act(async () => {
    isHidden = next;
    document.dispatchEvent(new Event("visibilitychange"));
  });
const press = (key: string) => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  act(() => void document.activeElement!.dispatchEvent(event));
  return event;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 29, 15, 42, 58, 400));
  isHidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => isHidden);
  onClose.mockClear();
  disc.render.mockClear();
  usePlayerStore.setState(usePlayerStore.getInitialState(), true);
  usePlayerStore.setState({
    currentSong: { id: "1", title: "晴天", artist: "甲;乙", duration: 240, source: "local" },
  });
  opener = document.createElement("button");
  host = document.createElement("div");
  document.body.append(opener, host);
  opener.focus();
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  opener.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("唱片钟", () => {
  it("没打开时什么都不放", async () => {
    const timers = vi.getTimerCount();
    await render(false);
    expect(host.childElementCount).toBe(0);
    expect(vi.getTimerCount()).toBe(timers);
  });

  it("在整秒上走，过整分往前转；唱片不跟着重画", async () => {
    await render();
    expect(spoken()).toBe("下午 3 点 42 分");
    expect(host.textContent).toContain("晴天甲、乙");
    expect(angle("second")).toBe(348);
    const drawn = disc.render.mock.calls.length;
    await wait(599);
    expect(angle("second")).toBe(348);
    await wait(1);
    expect(angle("second")).toBe(354);
    await wait(1000);
    expect(angle("second")).toBe(360);
    expect(angle("minute")).toBeCloseTo(43 * 6);
    expect(spoken()).toBe("下午 3 点 43 分");
    expect(disc.render).toHaveBeenCalledTimes(drawn);
  });

  it("藏起来就停，回来马上摆正、不慢慢转", async () => {
    await render();
    await wait(8000);
    await setHidden(true);
    expect(vi.getTimerCount()).toBe(0);
    vi.setSystemTime(new Date(2026, 11, 29, 18, 0, 5));
    await setHidden(false);
    expect(spoken()).toBe("晚上 6 点整");
    expect(angle("second")).toBe(30);
    expect(hand("second").hasAttribute("data-jump")).toBe(true);
    await wait(1000);
    expect(hand("second").hasAttribute("data-jump")).toBe(false);
  });

  it("没有歌时是空唱片，直说没有放歌，钟照走", async () => {
    usePlayerStore.setState({ currentSong: null });
    await render();
    expect(host.querySelector("[data-disc]")).toBeNull();
    expect(host.querySelector('[data-testid="blank-record"]')).not.toBeNull();
    expect(host.textContent).toContain("现在没有放歌");
    await wait(600);
    expect(angle("second")).toBe(354);
  });

  it("Esc 只关钟，不传给下面的一层；空格照常传下去", async () => {
    await render();
    const below = vi.fn();
    window.addEventListener("keydown", below);
    press(" ");
    expect(below).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
    expect(press("Escape").defaultPrevented).toBe(true);
    expect(below).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
    window.removeEventListener("keydown", below);
  });

  it("点哪里都退出，点「关闭」只算一次，双击的第二下不算", async () => {
    await render();
    act(() => void dialog().dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 })));
    expect(onClose).not.toHaveBeenCalled();
    act(() => dialog().click());
    act(() => host.querySelector("button")!.click());
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("焦点进来，Tab 走到「关闭」，关掉后回到原处", async () => {
    await render();
    expect(document.activeElement).toBe(dialog());
    press("Tab");
    expect(document.activeElement?.textContent).toBe("关闭");
    await render(false);
    expect(document.activeElement).toBe(opener);
  });

  it("三秒不动就藏起指针和「关闭」，动一下再出来", async () => {
    await render();
    await wait(3100);
    expect(dialog().hasAttribute("data-idle")).toBe(true);
    act(() => void window.dispatchEvent(new Event("pointermove")));
    expect(dialog().hasAttribute("data-idle")).toBe(false);
  });

  it("不能让屏幕常亮时说一句，几秒后收掉", async () => {
    await render();
    expect(status()).toBe("这个浏览器不能让屏幕一直亮着，要去系统设置里关掉自动熄屏");
    await wait(8000);
    expect(status()).toBe("");
  });
});
