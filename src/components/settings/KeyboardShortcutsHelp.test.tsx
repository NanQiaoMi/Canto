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
    await act(async () => button("自定义快捷键")?.click());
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
    expect(button("确认")).toBeUndefined();
    await press({ key: "f", ctrlKey: true, altKey: true });
    await act(async () => button("确认")?.click());
    expect(useKeyboardShortcutsStore.getState().getBinding("open-search")).toEqual(["Ctrl+Alt+F"]);
  });

  it("blocks conflicting shortcuts", async () => {
    await startRecording("Ctrl+K");
    await press({ key: "d", ctrlKey: true });
    expect(button("确认")?.disabled).toBe(true);
    expect(document.body.textContent).toContain("快捷键冲突");
  });
});
