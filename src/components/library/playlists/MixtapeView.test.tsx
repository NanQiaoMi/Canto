import React, { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { moveSong } from "@/lib/library/mixtape";
import type { Song } from "@/types/song";
import { MixtapeView } from "./MixtapeView";
import { drawTapeCard } from "./tapeCard";

vi.mock("./tapeCard", async (original) => ({
  ...(await original<typeof import("./tapeCard")>()),
  drawTapeCard: vi.fn(),
}));
const saveBlob = vi.hoisted(() => vi.fn());
vi.mock("@/components/audio/AudioTool", () => ({ saveBlob }));

const song = (id: string, minutes: number): Song => ({
  id,
  title: `歌${id}`,
  artist: "某人",
  duration: minutes * 60,
  source: "local",
});
const LIST = [song("1", 20), song("2", 20), song("3", 10), song("4", 0)];
const on = { play: vi.fn(), move: vi.fn(), note: vi.fn(), close: vi.fn() };

function Page({ songs: first = LIST, canEdit = true, description = "" }) {
  const [songs, setSongs] = useState(first);
  return (
    <MixtapeView
      playlist={{ id: "a", title: "夜路", songs, description }}
      songs={songs}
      currentSongId="2"
      canEdit={canEdit}
      onPlay={on.play}
      onMove={(from, to) => {
        on.move(from, to);
        setSongs(moveSong(songs, from, to));
      }}
      onSaveNote={on.note}
      onClose={on.close}
    />
  );
}

describe("混音带", () => {
  let host: HTMLDivElement;
  let root: Root;
  const show = (props: React.ComponentProps<typeof Page> = {}) =>
    act(async () => root.render(<Page {...props} />));
  const button = (text: string) =>
    [...host.querySelectorAll("button")].find((item) => item.textContent?.trim() === text)!;
  const click = (text: string) => act(async () => button(text).click());
  const sides = () =>
    [...host.querySelectorAll("section")].map((side) =>
      [...side.querySelectorAll("[data-row-main]")].map((row) => row.textContent)
    );
  const row = (index: number) => host.querySelector<HTMLElement>(`[data-index="${index}"]`)!;
  const main = (index: number) => row(index).querySelector<HTMLElement>("[data-row-main]")!;
  const key = (target: EventTarget, name: string, altKey = false) =>
    act(async () => {
      target.dispatchEvent(
        new KeyboardEvent("keydown", { key: name, altKey, bubbles: true, cancelable: true })
      );
    });
  const pointer = (target: EventTarget, type: string, y: number, pointerType = "mouse") =>
    act(async () => {
      const event = new MouseEvent(type, { bubbles: true, clientY: y, button: 0, buttons: 1 });
      target.dispatchEvent(Object.assign(event, { pointerType }));
    });
  /** 每行 46 高，从上往下排 */
  const layRows = () =>
    host.querySelectorAll<HTMLElement>("[data-index]").forEach((item) => {
      const top = Number(item.dataset.index) * 46;
      item.getBoundingClientRect = () => ({ top, height: 46, bottom: top + 46 }) as DOMRect;
    });

  beforeEach(() => {
    vi.clearAllMocks();
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
  });

  it("按 45 分钟一面分开，说清用了多少、为什么翻面、哪首没算", async () => {
    await show();
    expect(sides()).toEqual([
      ["歌1", "歌2"],
      ["歌3", "歌4"],
    ]);
    expect(host.textContent).toContain("用了 40 分，还空 5 分");
    expect(host.textContent).toContain("下一首《歌3》长 10 分，这面放不下，录到 B 面");
    expect(host.textContent).toContain("翻面");
    expect(host.textContent).toContain("有 1 首不知道多长，没算进时间");
    expect(row(1).getAttribute("aria-current")).toBe("true");
  });

  it("换成 30 分钟就重新分，三面要两盘", async () => {
    await show({ songs: [song("1", 20), song("2", 20), song("3", 20)] });
    await click("30 分钟");
    expect(sides()).toHaveLength(3);
    expect(host.textContent).toContain("要翻 3 面，一共 2 盘，最后一盘只录一面");
    expect(host.textContent).toContain("换第 2 盘");
  });

  it("点歌名从歌单里的那一首放起", async () => {
    await show();
    await act(async () => main(2).click());
    expect(on.play).toHaveBeenCalledWith(2);
  });

  it("Alt+上下挪一首，焦点跟着走，读屏听得到落在哪", async () => {
    await show();
    main(2).focus();
    await key(main(2), "ArrowUp", true);
    expect(on.move).toHaveBeenCalledWith(2, 1);
    expect(document.activeElement).toBe(main(1));
    expect(main(1).textContent).toBe("歌3");
    expect(host.querySelector('[aria-live="polite"].sr-only')?.textContent).toBe(
      "《歌3》挪到了 A 面第 2 首"
    );
    main(0).focus();
    await key(main(0), "ArrowUp", true);
    expect(on.move).toHaveBeenCalledTimes(1);
  });

  it("鼠标拖过 8 像素才算拿起，松手才改顺序，也不会顺带点歌", async () => {
    // 浏览器里点击紧跟着松手；这里把时钟停住，电脑忙时也一样
    vi.useFakeTimers();
    await show();
    layRows();
    await pointer(main(0), "pointerdown", 20);
    await pointer(window, "pointermove", 26);
    expect(row(0).dataset.lifted).toBeUndefined();
    await pointer(window, "pointermove", 130);
    expect(row(0).dataset.lifted).toBe("true");
    expect(row(2).dataset.drop).toBe("bottom");
    expect(host.textContent).toContain("B 面第 1 首，用了 20 分");
    expect(on.move).not.toHaveBeenCalled();
    await pointer(window, "pointerup", 130);
    expect(on.move).toHaveBeenCalledWith(0, 2);
    await act(async () => main(2).click());
    expect(on.play).not.toHaveBeenCalled();
    vi.runOnlyPendingTimers();
  });

  it("拖到一半按 Esc 只放弃拖动，再按一次才离开", async () => {
    await show();
    layRows();
    await pointer(main(0), "pointerdown", 20);
    await pointer(window, "pointermove", 130);
    await key(document.body, "Escape");
    expect(row(0).dataset.lifted).toBeUndefined();
    expect(on.close).not.toHaveBeenCalled();
    await pointer(window, "pointerup", 130);
    expect(on.move).not.toHaveBeenCalled();
    await key(document.body, "Escape");
    expect(on.close).toHaveBeenCalledTimes(1);
  });

  it("手指按住 0.35 秒才拿起，先滑走就是滚动", async () => {
    vi.useFakeTimers();
    await show();
    layRows();
    await pointer(main(0), "pointerdown", 20, "touch");
    await pointer(window, "pointermove", 60, "touch");
    await act(async () => vi.advanceTimersByTime(400));
    expect(row(0).dataset.lifted).toBeUndefined();
    await pointer(main(0), "pointerdown", 20, "touch");
    await act(async () => vi.advanceTimersByTime(400));
    expect(row(0).dataset.lifted).toBe("true");
    await pointer(window, "pointermove", 80, "touch");
    await pointer(window, "pointerup", 80, "touch");
    expect(on.move).toHaveBeenCalledWith(0, 1);
    // 让吞掉补来的点击的那个监听到点撤走
    vi.runOnlyPendingTimers();
  });

  it("不能改的歌单：挪不动，也没有写一句话", async () => {
    await show({ canEdit: false });
    layRows();
    await key(main(1), "ArrowUp", true);
    await pointer(main(0), "pointerdown", 20);
    await pointer(window, "pointermove", 130);
    await pointer(window, "pointerup", 130);
    expect(on.move).not.toHaveBeenCalled();
    expect(button("写一句话")).toBeUndefined();
  });

  it("写一句话：回车存，Esc 只收起输入框", async () => {
    await show();
    await click("写一句话");
    const box = host.querySelector("textarea")!;
    expect(document.activeElement).toBe(box);
    expect(box.closest("[data-library-layer]")).not.toBeNull();
    const type = (value: string) =>
      act(async () => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
          box,
          value
        );
        box.dispatchEvent(new Event("input", { bubbles: true }));
      });
    await type("不要了");
    await key(box, "Escape");
    expect(host.querySelector("textarea")).toBeNull();
    expect(on.close).not.toHaveBeenCalled();
    expect(on.note).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button("写一句话"));

    await click("写一句话");
    const again = host.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
        again,
        " 给下雨天\n听 "
      );
      again.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await key(again, "Enter");
    expect(on.note).toHaveBeenCalledWith("给下雨天 听");
  });

  it("存卡片：说存成了哪个文件，封面没取到也说；画不出来说原因", async () => {
    await show({ description: "晚安" });
    vi.mocked(drawTapeCard).mockResolvedValueOnce({ blob: new Blob(), isCoverLost: true });
    await click("存成卡片");
    expect(vi.mocked(drawTapeCard).mock.calls[0][0]).toMatchObject({ name: "夜路", note: "晚安" });
    expect(saveBlob).toHaveBeenCalledWith(expect.any(Blob), "夜路 混音带.png");
    expect(host.querySelector('[role="status"]')?.textContent).toBe(
      "存好了，去下载里找「夜路 混音带.png」。封面没取到，印的是空唱片"
    );
    vi.mocked(drawTapeCard).mockRejectedValueOnce(new Error("canvas unavailable"));
    await click("存成卡片");
    expect(host.querySelector('[role="status"]')?.textContent).toContain("没存成");
  });

  it("一首歌都没有时直说", async () => {
    await show({ songs: [] });
    expect(host.textContent).toContain("这张歌单还没有歌");
    expect(button("存成卡片")).toBeUndefined();
  });
});
