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
  it("opens on the recent-plays tab with queue history", async () => {
    const view = await renderPanel();

    expect(view.textContent).toContain("听歌记录");
    expect(tab("最近播放").getAttribute("aria-pressed")).toBe("true");
    expect(view.textContent).toContain("Recently Played Song");
  });

  it("switches to rankings and back", async () => {
    const view = await renderPanel();

    await act(async () => tab("排行").click());
    expect(tab("排行").getAttribute("aria-pressed")).toBe("true");
    expect(view.textContent).toContain("还没有听歌记录");
    expect(view.textContent).not.toContain("Recently Played Song");

    await act(async () => tab("最近播放").click());
    expect(view.textContent).toContain("Recently Played Song");
  });

  it("clears play history from the recent tab", async () => {
    const view = await renderPanel();
    const clear = Array.from(view.querySelectorAll("button")).find(
      (el) => el.textContent === "清空"
    );

    await act(async () => clear!.click());
    expect(useQueueStore.getState().history).toEqual([]);
    expect(view.textContent).toContain("还没有放过歌");
  });

  it("「今天」打开今天的日记，不停在上次看的那天；页面开着过了零点也对", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 4, 20, 23, 50) });
    useListeningJournalStore.setState({ selectedDate: "2026-05-01" });
    const view = await renderPanel();
    const today = Array.from(view.querySelectorAll("button")).find(
      (el) => el.textContent === "今天"
    );

    await act(async () => today!.click());
    expect(usePanelStore.getState().panels.listeningJournal).toBe(true);
    expect(useListeningJournalStore.getState().selectedDate).toBe("2026-05-20");

    vi.setSystemTime(new Date(2026, 4, 21, 0, 10));
    await act(async () => today!.click());
    expect(useListeningJournalStore.getState().selectedDate).toBe("2026-05-21");
  });
});
