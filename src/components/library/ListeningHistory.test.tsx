import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useListeningJournalStore } from "@/store/listeningJournalStore";
import { usePanelStore } from "@/store/panelStore";
import { useQueueStore } from "@/store/queueStore";

vi.mock("framer-motion", async () => {
  const ReactModule = await import("react");
  const strip = (tag: string) =>
    function Motion({
      initial: _initial,
      animate: _animate,
      exit: _exit,
      transition: _transition,
      ...props
    }: Record<string, unknown>) {
      return ReactModule.createElement(tag, props);
    };
  return {
    AnimatePresence: ({ children }: { children: React.ReactNode }) =>
      ReactModule.createElement(ReactModule.Fragment, null, children),
    motion: { div: strip("div") },
  };
});

vi.mock("next/image", () => ({
  default: ({ fill: _fill, ...props }: Record<string, unknown>) =>
    React.createElement("img", props),
}));

let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  localStorage.clear();
  useListeningJournalStore.setState({ eventsByDate: {} });
  useQueueStore.setState({
    history: [
      {
        id: "h1",
        title: "Recently Played Song",
        artist: "Someone",
        duration: 200,
        playedAt: Date.now(),
      },
    ],
  });
});

afterEach(() => {
  vi.useRealTimers();
  usePanelStore.getState().closeAllPanels();
  act(() => root?.unmount());
  root = null;
  container?.remove();
  container = null;
});

async function renderPanel() {
  const { ListeningHistory } = await import("./ListeningHistory");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(<ListeningHistory isOpen onClose={() => {}} />);
  });
  return container;
}

function tab(label: string) {
  const found = Array.from(container!.querySelectorAll("button[aria-pressed]")).find((el) =>
    el.textContent?.includes(label)
  );
  if (!found) throw new Error(`tab ${label} not found`);
  return found as HTMLButtonElement;
}

describe("ListeningHistory (merged 听歌记录 panel)", () => {
  it("一打开就是最近有记录的那天", async () => {
    const view = await renderPanel();

    expect(view.textContent).toContain("听歌记录");
    expect(tab("一天天看").getAttribute("aria-pressed")).toBe("true");
    expect(view.textContent).toContain("Recently Played Song");
  });

  it("switches to rankings and back", async () => {
    const view = await renderPanel();

    await act(async () => tab("排行").click());
    expect(tab("排行").getAttribute("aria-pressed")).toBe("true");
    expect(view.textContent).toContain("还没有听歌记录");
    expect(view.textContent).not.toContain("Recently Played Song");

    await act(async () => tab("一天天看").click());
    expect(view.textContent).toContain("Recently Played Song");
  });

  const word = (label: string) =>
    Array.from(container!.querySelectorAll("button")).find((el) => el.textContent === label)!;

  it("清空要先问一句，只清几点放了什么，每天的时长和写的话留着", async () => {
    const day = { date: "2026-05-20", note: "写过的话" };
    useListeningJournalStore.setState({
      eventsByDate: {
        "2026-05-20": [{ songId: "h1", playedAt: Date.now(), listenSeconds: 90 }],
      },
      days: { "2026-05-20": day },
    } as never);
    const view = await renderPanel();

    await act(async () => word("清空").click());
    expect(useQueueStore.getState().history).toHaveLength(1);
    await act(async () => word("清空").click());
    expect(useQueueStore.getState().history).toEqual([]);
    expect(useListeningJournalStore.getState().eventsByDate).toEqual({});
    expect(useListeningJournalStore.getState().days["2026-05-20"]).toEqual(day);
    expect(view.textContent).toContain("还没有放过歌");
  });

  it("断开的地方说隔了多久；没有时间的旧记录单独列，不编时间", async () => {
    const at = (hour: number) => new Date(2026, 4, 20, hour).getTime();
    const song = { title: "甲", artist: "某人", duration: 200 };
    useQueueStore.setState({
      history: [
        { ...song, id: "h1", playedAt: at(9) },
        { ...song, id: "h2", title: "乙", playedAt: at(12) },
        { ...song, id: "h3", title: "丙", playedAt: Number.NaN },
      ],
    });
    const view = await renderPanel();

    expect(view.textContent).toContain("隔了 3 小时");
    expect(view.textContent).toContain("上午 9:00");
    expect(view.textContent).toMatch(/没记下时间的.*丙/);
  });

  it("「写今天的日记」打开今天的日记，不停在上次看的那天；页面开着过了零点也对", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 4, 20, 23, 50) });
    useListeningJournalStore.setState({ selectedDate: "2026-05-01" });
    const view = await renderPanel();
    const today = Array.from(view.querySelectorAll("button")).find(
      (el) => el.textContent === "写今天的日记"
    );

    await act(async () => today!.click());
    expect(usePanelStore.getState().panels.listeningJournal).toBe(true);
    expect(useListeningJournalStore.getState().selectedDate).toBe("2026-05-20");

    vi.setSystemTime(new Date(2026, 4, 21, 0, 10));
    await act(async () => today!.click());
    expect(useListeningJournalStore.getState().selectedDate).toBe("2026-05-21");
  });
});
