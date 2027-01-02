import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAIStore } from "@/store/aiStore";
import { useKnowledgeStore } from "@/store/knowledgeStore";
import { usePanelStore } from "@/store/panelStore";
import { usePlayerStore } from "@/store/playerStore";
import { MusicBackstory } from "./MusicBackstory";

const setAi = (apiKey: string, isEnabled = true) =>
  useAIStore.setState({
    isEnabled,
    activeConfigId: "x",
    configs: [{ id: "x", name: "甲", baseUrl: "https://ai.test/v1", model: "m", apiKey }] as never,
  });

describe("歌曲故事", () => {
  let host: HTMLDivElement;
  let root: Root;
  const fetchMock = vi.fn();
  const text = () => document.querySelector("[data-widget-popover]")!.textContent!;
  const click = (label: string) =>
    act(async () => {
      [...document.querySelectorAll("button")].find((b) => b.textContent === label)!.click();
    });
  const open = async () => {
    await act(async () => root.render(<MusicBackstory />));
    await click("歌曲故事");
  };
  const reply = (content: string) => ({
    ok: true,
    json: async () => ({ choices: [{ message: { content } }] }),
  });

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    usePanelStore.getState().closeAllPanels();
    useKnowledgeStore.setState({ backstories: {}, metaphors: {}, lastRawResponse: undefined });
    usePlayerStore.setState({
      currentSong: { id: "a", title: "晴天", artist: "甲", duration: 1, source: "local" },
    });
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
    usePlayerStore.setState({ currentSong: null });
  });

  it("没设置 AI：说清楚，给一个直接去设置的按钮，不去问", async () => {
    setAi("");
    await open();
    expect(text()).toContain("还没设置 AI");
    expect(fetchMock).not.toHaveBeenCalled();
    await click("去设置 AI");
    expect(usePanelStore.getState().panels.aiSettings).toBe(true);
  });

  it("AI 关着时不问，说去打开", async () => {
    setAi("k", false);
    await open();
    expect(text()).toContain("关着");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("写好了就显示，并写明是 AI 写的；没有歌词时不拿空歌词去问", async () => {
    setAi("k");
    fetchMock.mockResolvedValue(reply("写在夏天的一首歌"));
    await open();
    await vi.waitFor(() => expect(text()).toContain("写在夏天的一首歌"));
    expect(text()).toContain("AI 写的，可能不准");
    await click("歌词里的画面");
    expect(text()).toContain("没有歌词");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("失败时说原因和怎么办，不摆原始响应，也不自己反复问", async () => {
    setAi("k");
    fetchMock.mockResolvedValue({ ok: false, status: 401 });
    await open();
    await vi.waitFor(() => expect(text()).toContain("不认这个密钥"));
    expect(text()).not.toContain("401");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockResolvedValue(reply("好了"));
    await click("再试一次");
    await vi.waitFor(() => expect(text()).toContain("好了"));
  });
});
