import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSleepTimerStore } from "@/store/sleepTimerStore";
import { SleepTimerPanel } from "./SleepTimerPanel";

describe("SleepTimerPanel", () => {
  let container: HTMLDivElement;
  let root: Root;
  const click = (text: string) =>
    act(async () =>
      [...container.querySelectorAll("button")].find((item) => item.textContent === text)!.click()
    );

  beforeEach(async () => {
    useSleepTimerStore.getState().setTimer(null);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root.render(<SleepTimerPanel isOpen onClose={() => undefined} />));
  });

  afterEach(async () => {
    useSleepTimerStore.getState().setTimer(null);
    await act(async () => root.unmount());
    container.remove();
  });

  it("starts the time on screen even when no length was picked", async () => {
    expect(container.querySelector('[role="timer"]')?.textContent).toBe("30:00");
    await click("开始");
    expect(useSleepTimerStore.getState()).toMatchObject({ minutes: 30, isActive: true });
    await click("暂停");
    expect(useSleepTimerStore.getState().isActive).toBe(false);
  });

  it("方向键一次一分钟，倒数时改了接着倒数，不用再点开始", async () => {
    const disc = container.querySelector<HTMLElement>('[role="slider"]')!;
    const leak = vi.fn();
    window.addEventListener("keydown", leak);
    const press = (key: string) =>
      act(async () => {
        disc.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      });
    await press("ArrowUp");
    expect(useSleepTimerStore.getState()).toMatchObject({ minutes: 31, isActive: false });
    await click("开始");
    await press("PageDown");
    expect(useSleepTimerStore.getState()).toMatchObject({ minutes: 26, isActive: true });
    expect(leak).not.toHaveBeenCalled();
    window.removeEventListener("keydown", leak);
  });

  it("拖到哪一圈，松手才定下来", async () => {
    const disc = container.querySelector<HTMLElement>('[role="slider"]')!;
    disc.getBoundingClientRect = () => new DOMRect(0, 0, 400, 400);
    const point = (type: string, clientX: number) =>
      act(async () => {
        disc.dispatchEvent(
          new MouseEvent(type, { bubbles: true, button: 0, clientX, clientY: 200 })
        );
      });
    await point("pointerdown", 300);
    await point("pointermove", 399);
    expect(container.querySelector('[role="timer"]')?.textContent).toBe("2:00:00");
    expect(useSleepTimerStore.getState().minutes).toBeNull();
    await point("pointerup", 399);
    expect(useSleepTimerStore.getState().minutes).toBe(120);
  });
});
