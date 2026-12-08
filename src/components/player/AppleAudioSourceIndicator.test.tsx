import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
