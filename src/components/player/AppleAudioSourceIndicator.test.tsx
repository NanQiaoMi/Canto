import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePlayerStore } from "@/store/playerStore";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { AppleAudioSourceIndicator } from "./AppleAudioSourceIndicator";

vi.mock("framer-motion", () => ({
  motion: new Proxy(
    {},
    {
      get:
        () =>
        ({
          children,
          whileHover: _whileHover,
          whileTap: _whileTap,
          ...props
        }: Record<string, unknown> & { children?: React.ReactNode }) =>
          React.createElement("div", props, children),
    }
  ),
}));

describe("AppleAudioSourceIndicator", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    useSourceConfigStore.setState({
      isManagementModalOpen: false,
      activeManagementTab: "lx_scripts",
    });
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

  it("never invents a quality rating", async () => {
    usePlayerStore.setState({ currentSong: null });
    await act(async () => root.render(<AppleAudioSourceIndicator />));
    expect(container.textContent).toBe("音源管理");

    await act(async () =>
      usePlayerStore.setState({
        currentSong: {
          id: "1",
          title: "T",
          artist: "A",
          duration: 60,
          source: "local",
          format: "mp3",
        },
      })
    );
    expect(container.textContent).toBe("MP3 · 本地文件");
    usePlayerStore.setState({ currentSong: null });
  });

  it("opens the unified SourceManagementModal on matrix tab when clicked", async () => {
    await act(async () => {
      root.render(<AppleAudioSourceIndicator />);
    });

    const indicator = container.firstElementChild;
    expect(indicator).not.toBeNull();

    await act(async () => {
      indicator?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(useSourceConfigStore.getState().isManagementModalOpen).toBe(true);
    expect(useSourceConfigStore.getState().activeManagementTab).toBe("matrix");
  });
});
