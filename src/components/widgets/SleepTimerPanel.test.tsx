import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
});
