import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { TopEdgeSearchTrigger } from "./TopEdgeSearchTrigger";
import { usePanelStore } from "@/store/panelStore";

describe("TopEdgeSearchTrigger", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    usePanelStore.setState({
      panels: {
        ...usePanelStore.getInitialState().panels,
      },
    });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  const moveTo = (clientY: number) =>
    act(async () => {
      window.dispatchEvent(new MouseEvent("mousemove", { clientY, bubbles: true }));
    });

  it("opens search after the mouse rests on the top edge", async () => {
    vi.useFakeTimers();
    await act(async () => root.render(<TopEdgeSearchTrigger />));

    await moveTo(10);
    expect(usePanelStore.getState().panels.search).toBe(false);

    await act(async () => vi.advanceTimersByTime(400));
    expect(usePanelStore.getState().panels.search).toBe(true);
    vi.useRealTimers();
  });

  it("ignores a drag that runs along the top edge", async () => {
    vi.useFakeTimers();
    await act(async () => root.render(<TopEdgeSearchTrigger />));
    window.dispatchEvent(new MouseEvent("mousemove", { clientY: 5, buttons: 1 }));
    await act(async () => vi.advanceTimersByTime(400));
    expect(usePanelStore.getState().panels.search).toBe(false);
    vi.useRealTimers();
  });

  it("ignores a mouse that only passes the top edge", async () => {
    vi.useFakeTimers();
    await act(async () => root.render(<TopEdgeSearchTrigger />));

    await moveTo(10);
    await moveTo(60);
    await act(async () => vi.advanceTimersByTime(400));
    await moveTo(5);
    document.documentElement.dispatchEvent(new MouseEvent("mouseleave"));
    await act(async () => vi.advanceTimersByTime(400));

    expect(usePanelStore.getState().panels.search).toBe(false);
    vi.useRealTimers();
  });

  it("does not stack search over an open panel", async () => {
    usePanelStore.getState().openPanel("eq");
    await act(async () => {
      root.render(<TopEdgeSearchTrigger />);
    });
    await act(async () => {
      window.dispatchEvent(new MouseEvent("mousemove", { clientY: 5, bubbles: true }));
    });

    expect(usePanelStore.getState().panels.search).toBe(false);
    expect(usePanelStore.getState().panels.eq).toBe(true);
  });

  it("does not open search panel when mouse moves below top 15px", async () => {
    await act(async () => {
      root.render(<TopEdgeSearchTrigger />);
    });

    expect(usePanelStore.getState().panels.search).toBe(false);

    await act(async () => {
      window.dispatchEvent(
        new MouseEvent("mousemove", {
          clientY: 50,
          bubbles: true,
        })
      );
    });

    expect(usePanelStore.getState().panels.search).toBe(false);
  });

  it("opens search panel on touch pull-down from top edge", async () => {
    await act(async () => {
      root.render(<TopEdgeSearchTrigger />);
    });

    expect(usePanelStore.getState().panels.search).toBe(false);

    // Touch start near top (clientY = 20)
    const touchStart = new TouchEvent("touchstart", {
      touches: [{ clientY: 20 } as unknown as Touch],
      bubbles: true,
    });
    await act(async () => {
      window.dispatchEvent(touchStart);
    });

    // Touch move down (clientY = 60 => delta 40px > 30px)
    const touchMove = new TouchEvent("touchmove", {
      touches: [{ clientY: 60 } as unknown as Touch],
      bubbles: true,
    });
    await act(async () => {
      window.dispatchEvent(touchMove);
    });

    expect(usePanelStore.getState().panels.search).toBe(true);
  });
});
