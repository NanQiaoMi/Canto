import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JournalPlayEvent } from "@/lib/journal/listeningJournal";
import type { Song } from "@/types/song";
import { CalendarPage, hasCalendar } from "./CalendarPage";

const play = (songId: string, listenSeconds: number, playedAt = 0): JournalPlayEvent => ({
  songId,
  listenSeconds,
  playedAt,
});
const songs = ["a", "b"].map(
  (id) => ({ id, title: `歌${id}`, artist: "甲;乙", audioUrl: "", cover: `/${id}.png` }) as Song
);
const findSong = (id: string) => songs.find((song) => song.id === id);

describe("听歌日历这一页", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 29, 12));
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
  });

  const events = {
    "2026-11-30": [play("a", 120)],
    "2026-12-24": [play("a", 600), play("b", 1500)],
    "2026-12-28": [play("gone", 300)],
  };
  const show = (props: Partial<React.ComponentProps<typeof CalendarPage>> = {}) =>
    act(async () =>
      root.render(<CalendarPage eventsByDate={events} findSong={findSong} {...props} />)
    );
  const cell = (date: string) => host.querySelector<HTMLElement>(`[data-date="${date}"]`)!;
  const button = (text: string) =>
    [...host.querySelectorAll("button")].find((item) => item.textContent?.includes(text))!;
  const stops = () => [...host.querySelectorAll('[role="grid"] button[tabindex="0"]')];

  it("没有记录就没有这一页", async () => {
    expect(hasCalendar({})).toBe(false);
    expect(hasCalendar({ "2026-12-01": [] })).toBe(false);
    expect(hasCalendar(events)).toBe(true);
    await show({ eventsByDate: {} });
    expect(host.textContent).toBe("");
  });

  it("先看最近听歌的那天；歌不在曲库里就直说，格子不放封面", async () => {
    await show();
    expect(stops()).toEqual([cell("2026-12-28")]);
    expect(host.textContent).toContain("12 月 28 日 听了 5 分钟，1 首歌");
    expect(host.textContent).toContain("这天放的歌已经不在曲库里了");
    expect(cell("2026-12-28").querySelector("img")).toBeNull();
    expect(cell("2026-12-24").querySelector("img")).not.toBeNull();
    expect(cell("2026-12-25").textContent).toBe("25");
    expect(cell("2026-12-30")).toBeNull();
  });

  it("点一天看那天的歌，点歌就放", async () => {
    const onPlay = vi.fn();
    await show({ onPlay });
    await act(async () => cell("2026-12-24").click());
    expect(host.textContent).toContain("12 月 24 日 听了 35 分钟，2 首歌");
    expect([...host.querySelectorAll("li")].map((item) => item.textContent)).toEqual([
      "歌b 甲、乙25 分钟",
      "歌a 甲、乙10 分钟",
    ]);
    await act(async () => button("歌b").click());
    expect(onPlay).toHaveBeenCalledWith(songs[1]);
    await act(async () => cell("2026-12-25").click());
    expect(host.textContent).toContain("12 月 25 日 没有听歌的记录");
  });

  it("方向键在格子里走，不翻页；一次只有一格能用 Tab 停", async () => {
    await show();
    const onOuterKey = vi.fn();
    // 小册子就是这样在外层直接听的
    host.addEventListener("keydown", onOuterKey);
    const press = (key: string) =>
      act(async () => {
        document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      });
    cell("2026-12-28").focus();
    const walk = async (key: string, date: string) => {
      await press(key);
      expect(document.activeElement).toBe(cell(date));
      expect(stops()).toEqual([cell(date)]);
    };
    await walk("ArrowRight", "2026-12-29");
    await walk("ArrowRight", "2026-12-29");
    await walk("ArrowUp", "2026-12-22");
    await walk("Home", "2026-12-01");
    await walk("ArrowLeft", "2026-12-01");
    await walk("ArrowDown", "2026-12-08");
    await walk("End", "2026-12-29");
    expect(onOuterKey).not.toHaveBeenCalled();
    await press("Escape");
    expect(onOuterKey).toHaveBeenCalledTimes(1);
  });

  it("只在有记录的月份之间走，换了月份方向键照样能用", async () => {
    await show();
    expect(button("下个月").getAttribute("aria-disabled")).toBe("true");
    await act(async () => button("下个月").click());
    expect(host.querySelector("[role=grid]")!.getAttribute("aria-label")).toBe("2026 年 12 月");
    await act(async () => button("上个月").click());
    expect(host.querySelector("[role=grid]")!.getAttribute("aria-label")).toBe("2026 年 11 月");
    expect(stops()).toEqual([cell("2026-11-30")]);
    cell("2026-11-30").focus();
    await act(async () => {
      cell("2026-11-30").dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })
      );
    });
    expect(document.activeElement).toBe(cell("2026-11-29"));
  });

  it("只有一个月就没有上个月、下个月；印在长图上的没有按钮", async () => {
    await show({ eventsByDate: { "2026-12-24": events["2026-12-24"] } });
    expect(button("上个月")).toBeUndefined();
    expect(button("存成图片")).toBeDefined();
    await act(async () => root.unmount());
    root = createRoot(host);
    await act(async () =>
      root.render(
        <CalendarPage
          eventsByDate={{ "2026-12-28": events["2026-12-28"] }}
          findSong={findSong}
          still
        />
      )
    );
    expect(host.querySelector("button")).toBeNull();
    expect(host.textContent).toContain("记下了 1 天，一共听了 5 分钟");
  });
});
