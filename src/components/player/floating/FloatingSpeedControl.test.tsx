import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { FloatingSpeedControl } from "./FloatingSpeedControl";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";

describe("FloatingSpeedControl", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    useAudioStore.setState({ playbackRate: 1.0 });
    usePlayerStore.setState({ playbackRate: 1.0 });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("renders trigger button in collapsed state initially", () => {
    act(() => {
      root.render(<FloatingSpeedControl />);
    });

    const trigger = container.querySelector('[data-testid="floating-speed-trigger"]');
    expect(trigger).toBeTruthy();
    expect(document.querySelector("[data-widget-popover]")).toBeNull();
  });

  it("expands speed menu when trigger button is clicked", () => {
    act(() => {
      root.render(<FloatingSpeedControl />);
    });

    const trigger = container.querySelector(
      '[data-testid="floating-speed-trigger"]'
    ) as HTMLButtonElement;
    act(() => {
      trigger.click();
    });

    const menu = document.querySelector("[data-widget-popover]");
    expect(menu).toBeTruthy();
    expect(menu!.textContent).toContain("播放速度");
    expect(menu!.textContent).toContain("1倍");
  });

  it("switches speed when preset chip is clicked", () => {
    act(() => {
      root.render(<FloatingSpeedControl />);
    });

    const trigger = container.querySelector(
      '[data-testid="floating-speed-trigger"]'
    ) as HTMLButtonElement;
    act(() => {
      trigger.click();
    });

    const chip125 = document.querySelector(
      '[data-testid="speed-preset-1.25"]'
    ) as HTMLButtonElement;
    expect(chip125).toBeTruthy();

    act(() => {
      chip125.click();
    });

    expect(useAudioStore.getState().playbackRate).toBe(1.25);
    expect(usePlayerStore.getState().playbackRate).toBe(1.25);
  });

  it("shows reset button when custom speed is active and clicking resets to 1.0x", () => {
    useAudioStore.setState({ playbackRate: 1.5 });
    usePlayerStore.setState({ playbackRate: 1.5 });

    act(() => {
      root.render(<FloatingSpeedControl />);
    });

    const trigger = container.querySelector(
      '[data-testid="floating-speed-trigger"]'
    ) as HTMLButtonElement;
    act(() => {
      trigger.click();
    });

    const resetButton = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "恢复原速"
    )!;
    expect(resetButton).toBeTruthy();

    act(() => {
      resetButton.click();
    });

    expect(useAudioStore.getState().playbackRate).toBe(1.0);
    expect(usePlayerStore.getState().playbackRate).toBe(1.0);
  });

  it("closes the menu when clicking outside", async () => {
    act(() => {
      root.render(<FloatingSpeedControl />);
    });

    const trigger = container.querySelector(
      '[data-testid="floating-speed-trigger"]'
    ) as HTMLButtonElement;
    act(() => {
      trigger.click();
    });

    expect(document.querySelector("[data-widget-popover]")).toBeTruthy();

    act(() => {
      document.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    });

    await vi.waitFor(() => expect(document.querySelector("[data-widget-popover]")).toBeNull());
  });

  it("点一下马上打开；双击回到原速", () => {
    usePlayerStore.setState({
      playbackRate: 1.5,
      currentSong: { id: "a", title: "a", artist: "b", duration: 180, source: "local" },
    });
    act(() => {
      root.render(<FloatingSpeedControl />);
    });
    const trigger = container.querySelector<HTMLButtonElement>("button")!;
    act(() => trigger.click());
    expect(document.querySelector("[data-widget-popover]")!.textContent).toContain(
      "这首放完要 2:00"
    );
    act(() => {
      trigger.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    });
    expect(usePlayerStore.getState().playbackRate).toBe(1);
    usePlayerStore.setState({ currentSong: null });
  });
});
