/* eslint-disable @typescript-eslint/no-explicit-any */
// 测试桩（React/Store mock、部分状态对象）用宽松类型是刻意的，收紧只会引入与被测逻辑无关的噪音
import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { AILinerNotes } from "./AILinerNotes";
import { useAudioStore } from "@/store/audioStore";
import { useLinerNotesStore } from "@/store/linerNotesStore";
import { usePanelStore } from "@/store/panelStore";
import { useUiShellStore } from "@/store/uiShellStore";

describe("AILinerNotes Component", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    useLinerNotesStore.getState().clearCache();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("renders null when there is no currentSong", async () => {
    useAudioStore.setState({ currentSong: null });

    await act(async () => {
      root.render(<AILinerNotes />);
    });

    expect(container.innerHTML).toBe("");
  });

  it("shows the generated note only, never a placeholder sentence", async () => {
    const getNotes = vi.fn().mockResolvedValue(null);
    useLinerNotesStore.setState({ getNotes });
    useAudioStore.setState({
      currentSong: {
        id: "song-1",
        title: "晴天",
        artist: "周杰伦",
        duration: 240,
        source: "netease",
      },
    });

    await act(async () => {
      root.render(<AILinerNotes />);
    });
    expect(container.innerHTML).toBe("");

    getNotes.mockResolvedValue("雨停以后的操场");
    await act(async () => root.render(<AILinerNotes key="again" />));
    expect(container.textContent).toContain("雨停以后的操场");

    // 面板打开或离开首页时让位
    await act(async () => usePanelStore.getState().openPanel("eq"));
    expect(container.innerHTML).toBe("");
    await act(async () => usePanelStore.getState().closePanel("eq"));
    expect(container.textContent).toContain("雨停以后的操场");
    await act(async () => useUiShellStore.setState({ currentView: "player" }));
    expect(container.innerHTML).toBe("");
    await act(async () => useUiShellStore.setState({ currentView: "home" }));
  });
});
