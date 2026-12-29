import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { touch } from "@/lib/touch/touchForTest";
import { SideSheet, SongRow } from "./SideSheet";

const setPhone = (isPhone: boolean) =>
  vi.stubGlobal(
    "matchMedia",
    (query: string) =>
      ({
        matches: isPhone && query.includes("max-width: 759px"),
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
      }) as unknown as MediaQueryList
  );

describe("SideSheet 用手指收起", () => {
  let host: HTMLElement;
  let root: Root;
  const onClose = vi.fn();

  beforeEach(() => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const open = async () => {
    await act(async () =>
      root.render(
        <SideSheet isOpen title="面板" onClose={onClose}>
          <p>内容</p>
        </SideSheet>
      )
    );
    const sheet = host.querySelector<HTMLElement>('[role="dialog"]')!;
    Object.defineProperty(sheet, "clientWidth", { value: 560 });
    Object.defineProperty(sheet, "clientHeight", { value: 800 });
    return sheet;
  };

  it("宽屏往右划过半就收起", async () => {
    setPhone(false);
    const sheet = await open();
    touch(sheet, "start", 0, 0, 0);
    touch(sheet, "move", 10, 0, 100);
    touch(sheet, "move", 310, 0, 1500);
    expect(sheet.style.transform).toBe("translateX(300px)");
    touch(sheet, "end", 310, 0, 1700);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("划到一半以内松手弹回，不收起", async () => {
    setPhone(false);
    const sheet = await open();
    touch(sheet, "start", 0, 0, 0);
    touch(sheet, "move", 10, 0, 100);
    touch(sheet, "move", 210, 0, 1500);
    touch(sheet, "end", 210, 0, 1700);
    expect(onClose).not.toHaveBeenCalled();
    expect(sheet.style.transform).toBe("");
  });

  it("手机上往下甩一下就收起，往右划没有反应", async () => {
    setPhone(true);
    const sheet = await open();
    touch(sheet, "start", 0, 0, 0);
    touch(sheet, "move", 300, 0, 20);
    touch(sheet, "end", 300, 0, 30);
    expect(onClose).not.toHaveBeenCalled();
    touch(sheet, "start", 0, 0, 100);
    touch(sheet, "move", 0, 10, 110);
    touch(sheet, "move", 0, 90, 150);
    expect(sheet.style.transform).toBe("translateY(80px)");
    touch(sheet, "end", 0, 90, 160);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("收起只是退回上一级时，纸要弹回原位", async () => {
    vi.useFakeTimers();
    setPhone(false);
    const sheet = await open();
    touch(sheet, "start", 0, 0, 0);
    touch(sheet, "move", 10, 0, 100);
    touch(sheet, "move", 400, 0, 1500);
    touch(sheet, "end", 400, 0, 1700);
    expect(sheet.style.transform).not.toBe("");
    await act(async () => vi.advanceTimersByTimeAsync(80));
    expect(sheet.style.transform).toBe("");
  });

  it("只有能点的行才算列表的一行", async () => {
    await act(async () =>
      root.render(
        <>
          <SongRow title="能放" note="" onClick={() => {}} />
          <SongRow title="只看" note="" />
        </>
      )
    );
    expect(host.querySelectorAll("[data-list-row]")).toHaveLength(1);
    expect(host.querySelector("[data-row-main]")?.textContent).toBe("能放");
  });
});
