import React, { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { scrubTime } from "@/lib/disc/scrub";
import { useDiscScrub } from "./useDiscScrub";

const seekTo = vi.hoisted(() => vi.fn());
vi.mock("@/domain/playback/playbackCommands", () => ({ playbackCommands: { seekTo } }));
vi.mock("@/lib/playback/playbackClock", () => ({
  getPlaybackClockSnapshot: () => ({ currentTime: 20, duration: 100, isPlaying: true }),
}));

const onOpen = vi.fn();
function Disc() {
  const ref = useRef<HTMLButtonElement>(null);
  useDiscScrub(ref, true);
  return <button ref={ref} onClick={onOpen} />;
}

describe("useDiscScrub", () => {
  let host: HTMLElement;
  let root: Root;
  const disc = () => host.querySelector("button")!;
  /** 唱片半径 200，圆心在 (200, 200)；角度从正右边起，顺时针 */
  const send = (kind: string, degrees: number, radius = 190) => {
    const angle = (degrees * Math.PI) / 180;
    const event = new MouseEvent(kind, {
      bubbles: true,
      cancelable: true,
      clientX: 200 + Math.cos(angle) * radius,
      clientY: 200 + Math.sin(angle) * radius,
      buttons: kind === "pointerup" ? 0 : 1,
    });
    Object.defineProperty(event, "pointerId", { value: 1 });
    Object.defineProperty(event, "pointerType", { value: "mouse" });
    disc().dispatchEvent(event);
  };
  const click = () => disc().dispatchEvent(new MouseEvent("click", { bubbles: true }));

  beforeEach(async () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root.render(<Disc />));
    disc().getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 400 }) as DOMRect;
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.clearAllMocks();
  });

  it("顺时针拨半圈往前 13 秒，松手才跳，也不当成点击", () => {
    send("pointerdown", 0);
    send("pointermove", 10);
    for (let at = 40; at <= 190; at += 30) send("pointermove", at);
    expect(scrubTime.get()).toBeCloseTo(33, 5);
    expect(seekTo).not.toHaveBeenCalled();
    send("pointerup", 190);
    click();
    expect(seekTo.mock.calls[0][0]).toBeCloseTo(33, 5);
    expect(scrubTime.get()).toBeNull();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("往回拨到开头就停住", () => {
    send("pointerdown", 0);
    for (let at = -10; at >= -400; at -= 30) send("pointermove", at);
    expect(scrubTime.get()).toBe(0);
    send("pointerup", -400);
    expect(seekTo).toHaveBeenCalledWith(0);
  });

  it("没拨动 8 像素、或者点在中间，都只是点击", () => {
    send("pointerdown", 0);
    send("pointermove", 2);
    send("pointerup", 2);
    click();
    send("pointerdown", 0, 60);
    send("pointermove", 90, 60);
    send("pointerup", 90, 60);
    click();
    expect(onOpen).toHaveBeenCalledTimes(2);
    expect(seekTo).not.toHaveBeenCalled();
  });

  it("Esc 放弃，换歌时放手，都不跳", async () => {
    send("pointerdown", 0);
    send("pointermove", 10);
    send("pointermove", 60);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(scrubTime.get()).toBeNull();
    send("pointerdown", 0);
    send("pointermove", 10);
    await act(async () => root.render(null));
    expect(scrubTime.get()).toBeNull();
    expect(seekTo).not.toHaveBeenCalled();
  });
});
