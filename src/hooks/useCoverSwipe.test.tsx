import React, { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { touch } from "@/lib/touch/touchForTest";
import { useCoverSwipe } from "./useCoverSwipe";

const controls = vi.hoisted(() => ({ skip: vi.fn(), isSkipDisabled: false }));
vi.mock("@/hooks/usePlaybackControls", () => ({ usePlaybackControls: () => controls }));

function Cover() {
  const ref = useRef<HTMLSpanElement>(null);
  useCoverSwipe(ref, "a");
  return <span ref={ref} />;
}

describe("useCoverSwipe", () => {
  let host: HTMLElement;
  let root: Root;
  let isPhone = true;

  beforeEach(async () => {
    isPhone = true;
    controls.isSkipDisabled = false;
    vi.stubGlobal("matchMedia", () => ({ matches: isPhone }));
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  const swipe = async (to: number) => {
    await act(async () => root.render(<Cover />));
    const cover = host.querySelector("span")!;
    Object.defineProperty(cover, "clientWidth", { value: 104, configurable: true });
    touch(cover, "start", 0, 0, 0);
    touch(cover, "move", Math.sign(to) * 10, 0, 100);
    touch(cover, "move", to, 0, 900);
    touch(cover, "end", to, 0, 1200);
    return cover;
  };

  it("往左是下一首，往右是上一首", async () => {
    await swipe(-90);
    expect(controls.skip).toHaveBeenLastCalledWith("next");
    await swipe(90);
    expect(controls.skip).toHaveBeenLastCalledWith("previous");
  });

  it("没划够就弹回，不换歌", async () => {
    const cover = await swipe(-40);
    expect(controls.skip).not.toHaveBeenCalled();
    expect(cover.style.transform).toBe("");
  });

  it("没有别的歌可换时划不走", async () => {
    controls.isSkipDisabled = true;
    const cover = await swipe(-200);
    expect(controls.skip).not.toHaveBeenCalled();
    expect(cover.style.transform).toBe("");
  });

  it("宽屏不占用这个手势", async () => {
    isPhone = false;
    await swipe(-90);
    expect(controls.skip).not.toHaveBeenCalled();
  });
});
