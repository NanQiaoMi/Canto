import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useKeyboardShortcutsStore } from "@/store/keyboardShortcutsStore";
import { KeyboardShortcutsHelp } from "./KeyboardShortcutsHelp";

describe("KeyboardShortcutsHelp customization", () => {
  let container: HTMLDivElement;
  let root: Root;
  const button = (text: string) =>
    Array.from(document.body.querySelectorAll("button")).find((b) => b.textContent === text);
  const press = (init: KeyboardEventInit) =>
    act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { cancelable: true, ...init }));
    });

  beforeEach(async () => {
    useKeyboardShortcutsStore.getState().resetAll();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root.render(<KeyboardShortcutsHelp isOpen onClose={vi.fn()} />));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    useKeyboardShortcutsStore.getState().resetAll();
  });

  const startRecording = async (binding: string) => {
    const kbd = Array.from(document.body.querySelectorAll("kbd")).find(
      (el) => el.textContent === binding
    );
    await act(async () => kbd?.click());
  };

  it("records a combination as one binding and ignores bare modifiers", async () => {
    await startRecording("Ctrl+K");
    await press({ key: "Control", ctrlKey: true });
    expect(button("就用它")).toBeUndefined();
    await press({ key: "f", ctrlKey: true, altKey: true });
    await act(async () => button("就用它")?.click());
    expect(useKeyboardShortcutsStore.getState().getBinding("open-search")).toEqual(["Ctrl+Alt+F"]);
  });

  it("blocks conflicting shortcuts", async () => {
    await startRecording("Ctrl+K");
    await press({ key: "d", ctrlKey: true });
    expect(button("就用它")?.disabled).toBe(true);
    expect(document.body.textContent).toContain("快捷键重了");
  });

  it("「不要」只在点到的那一行出现", async () => {
    const drops = () => document.body.querySelectorAll('[aria-label^="不要"]');
    expect(drops()).toHaveLength(0);
    await startRecording("Ctrl+K");
    expect(drops()).toHaveLength(1);
    await act(async () => (drops()[0] as HTMLElement).click());
    expect(useKeyboardShortcutsStore.getState().getBinding("open-search")).toEqual([]);
    expect(document.body.textContent).toContain("没有设");
  });

  it("点键盘上的键，选中下面那一行；一个键有几条就轮着来", async () => {
    const key = document.body.querySelector<HTMLElement>('[aria-label^="F："]')!;
    expect(key.dataset.use).toBe("alone");
    const selected = () =>
      document.body.querySelector('[aria-current="true"]')?.getAttribute("data-binding");
    await act(async () => key.click());
    expect(selected()).toBe("fullscreen");
    await act(async () => key.click());
    expect(selected()).toBe("fullscreen-lyrics");
    // 只是选中，没有开始录，随手按键不会改掉
    await press({ key: "x" });
    expect(useKeyboardShortcutsStore.getState().overrides).toEqual([]);
  });
});
