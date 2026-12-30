import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reportStart } from "@/lib/stats/reportStart";
import { usePanelStore } from "@/store/panelStore";
import { useStatsAchievementsStore } from "@/store/statsAchievementsStore";
import { MAX_TOASTS, useToastStore } from "@/store/toastStore";
import { AwardNote } from "./AwardNote";

describe("成就提示", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    vi.useFakeTimers();
    useStatsAchievementsStore.setState(useStatsAchievementsStore.getInitialState(), true);
    useToastStore.setState({ toasts: [] });
    usePanelStore.getState().closeAllPanels();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => root.render(<AwardNote />));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    useToastStore.setState({ toasts: [] });
    reportStart.set("booklet");
    Reflect.deleteProperty(document, "elementFromPoint");
    vi.useRealTimers();
  });

  const win = (...ids: string[]) =>
    act(async () =>
      ids.forEach((id) => useStatsAchievementsStore.getState().unlockAchievement(id))
    );
  const wait = (seconds: number) => act(async () => vi.advanceTimersByTime(seconds * 1000));
  const messages = () => useToastStore.getState().toasts.map(({ message }) => message);

  it("一个：刻线徽章、名字和说明，没有表情图标", async () => {
    await win("plays-1");
    expect(host.querySelectorAll('[data-award="won"]')).toHaveLength(1);
    expect(host.textContent).toContain("初次见面");
    expect(host.textContent).toContain("累计播放 1 首歌曲");
    expect(host.textContent).not.toContain("🎵");
  });

  it("同时几个合成一张，关一次全关；普通提示不受影响", async () => {
    useToastStore.getState().showToast("别的提示", "info");
    await win("plays-1", "songs-1", "artists-1", "streak-3");
    expect(host.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(host.querySelectorAll('[data-award="won"]')).toHaveLength(4);
    expect(host.textContent).toContain("4 个新成就");
    expect(host.textContent).toContain("三天打鱼");

    await act(async () => host.querySelector<HTMLElement>("[aria-label=关闭提示]")!.click());
    expect(messages()).toEqual(["别的提示"]);
  });

  it("再多成就也不会把「撤销」挤掉", async () => {
    useToastStore.getState().showToast("删掉了", "info", 5000);
    const ids = useStatsAchievementsStore
      .getState()
      .achievements.slice(0, MAX_TOASTS + 2)
      .map(({ id }) => id);
    await win(...ids);
    expect(messages()[0]).toBe("删掉了");
    expect(messages()).toHaveLength(MAX_TOASTS + 3);
  });

  it("看见了几秒才收起；被面板盖住时一直等着", async () => {
    let front: Element | null = document.body;
    document.elementFromPoint = () => front;
    await win("plays-1");
    await wait(30);
    expect(host.textContent).toContain("初次见面");
    front = host.querySelector("[data-award]");
    await wait(5);
    expect(host.textContent).toContain("初次见面");
    await wait(2);
    expect(host.textContent).toBe("");
  });

  it("开着面板时先不出来，关了面板再出来", async () => {
    act(() => usePanelStore.getState().openPanel("queue"));
    await win("plays-1");
    await wait(30);
    expect(host.textContent).toBe("");
    act(() => usePanelStore.getState().closeAllPanels());
    expect(host.textContent).toContain("初次见面");
  });

  it("点开直接到听歌报告的成就页", async () => {
    await win("plays-1");
    await act(async () => host.querySelector<HTMLElement>("[title=看成就]")!.click());
    expect(usePanelStore.getState().panels.dnaJournal).toBe(true);
    expect(reportStart.get()).toBe("awards");
    expect(messages()).toEqual([]);
  });
});
