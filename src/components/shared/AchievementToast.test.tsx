import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useStatsAchievementsStore } from "@/store/statsAchievementsStore";
import { useToastStore } from "@/store/toastStore";
import { AchievementToastContainer } from "./AchievementToast";

describe("成就提示", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    useStatsAchievementsStore.setState(useStatsAchievementsStore.getInitialState(), true);
    useToastStore.setState({ toasts: [] });
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => root.render(<AchievementToastContainer />));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    useToastStore.setState({ toasts: [] });
  });

  const win = (...ids: string[]) =>
    act(async () =>
      ids.forEach((id) => useStatsAchievementsStore.getState().unlockAchievement(id))
    );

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
    expect(host.textContent).toContain("拿到 4 个成就");
    expect(host.textContent).toContain("三天打鱼");

    await act(async () => host.querySelector<HTMLElement>("[aria-label=关闭提示]")!.click());
    const left = useToastStore.getState().toasts;
    expect(left.map((toast) => toast.message)).toEqual(["别的提示"]);
  });

  it("放在左下角；只有可视化页下面摆着歌名和胶片，才挪到上面", () => {
    const names = host.querySelector('[data-fly="award"]')!.className.split(/\s+/);
    const onStage = names.filter((name) => name.includes("data-stage-on"));
    const usual = names.filter((name) => !onStage.includes(name)).join(" ");
    expect(usual).toMatch(/\bleft-5\b/);
    expect(usual).toMatch(/\bbottom-/);
    expect(usual).not.toMatch(/\b(right|top)-/);
    expect(onStage.join(" ")).toMatch(/top-/);
  });
});
