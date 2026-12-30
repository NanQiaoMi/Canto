import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePanelBusy, PanelLifecycleProvider } from "@/components/shared/panelLifecycle";
import { isPanelBusy } from "@/lib/panels/panelExclusivity";
import { usePanelStore } from "@/store/panelStore";
import { usePanelEscape } from "./usePanelEscape";

function Host({ busy = false }: { busy?: boolean }) {
  usePanelEscape();
  return (
    <PanelLifecycleProvider active name="formatConverter">
      <Task busy={busy} />
    </PanelLifecycleProvider>
  );
}

function Task({ busy }: { busy: boolean }) {
  usePanelBusy(busy);
  return null;
}

describe("usePanelEscape", () => {
  let root: Root;
  const downstream = vi.fn();
  const panels = () => usePanelStore.getState().panels;
  const pressEscape = () =>
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

  beforeEach(async () => {
    usePanelStore.setState(usePanelStore.getInitialState(), true);
    // 先注册的下游监听代表全局快捷键：捕获阶段截断后不应再收到
    window.addEventListener("keydown", downstream);
    root = createRoot(document.createElement("div"));
    await act(async () => root.render(<Host />));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    window.removeEventListener("keydown", downstream);
    downstream.mockClear();
  });

  it("closes only the topmost panel per key press", () => {
    usePanelStore.getState().openPanel("queue");
    usePanelStore.getState().openPanel("search");
    const input = document.body.appendChild(document.createElement("input"));
    input.focus();

    pressEscape();
    expect(document.activeElement).not.toBe(input);
    input.remove();
    expect(panels().search).toBe(false);
    expect(panels().queue).toBe(true);
    expect(downstream).not.toHaveBeenCalled();
  });

  it("closes panels that have no Escape handling of their own", () => {
    usePanelStore.getState().openPanel("backupRestore");
    pressEscape();
    expect(panels().backupRestore).toBe(false);
    expect(downstream).not.toHaveBeenCalled();
  });

  it("leaves Escape to self-handling panels and to the page when nothing is open", () => {
    pressEscape();
    expect(downstream).toHaveBeenCalledTimes(1);

    usePanelStore.getState().openPanel("shelf3D");
    pressEscape();
    expect(downstream).toHaveBeenCalledTimes(2);
    expect(panels().shelf3D).toBe(true);
  });

  it("面板里有更上一层时先让它收：正在问话、搜着字、拖着东西", () => {
    usePanelStore.getState().openPanel("backupRestore");
    const input = document.body.appendChild(document.createElement("input"));
    input.dataset.takesEscape = "";
    input.focus();
    pressEscape();
    expect(panels().backupRestore).toBe(true);
    expect(downstream).toHaveBeenCalledTimes(1);

    input.blur();
    pressEscape();
    expect(panels().backupRestore).toBe(false);

    usePanelStore.getState().openPanel("backupRestore");
    input.dataset.takesEscape = "drag";
    pressEscape();
    expect(panels().backupRestore).toBe(true);
    input.remove();
  });

  it("keeps a panel open while its task runs", async () => {
    usePanelStore.getState().openPanel("formatConverter");
    await act(async () => root.render(<Host busy />));
    expect(isPanelBusy("formatConverter")).toBe(true);
    pressEscape();
    expect(panels().formatConverter).toBe(true);

    await act(async () => root.render(<Host />));
    expect(isPanelBusy("formatConverter")).toBe(false);
    pressEscape();
    expect(panels().formatConverter).toBe(false);
  });
});
