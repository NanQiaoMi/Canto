import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePanelStore } from "@/store/panelStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { setHydrationStatus } from "@/lib/hydrationStatus";
import DataManagerPage from "./page";

const mocks = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, prefetch: vi.fn() }),
  usePathname: () => "/data-manager",
}));

vi.mock("@/components/library/UnifiedDataManagerHub", () => ({
  UnifiedDataManagerHub: () => <main data-testid="library-manager" />,
}));

vi.mock("@/components/player/QueuePanel", () => ({
  QueuePanel: ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) =>
    isOpen ? (
      <section role="dialog" aria-label="接着放" data-testid="loaded-queue-panel">
        <button type="button" aria-label="关闭队列" onClick={onClose}>
          关闭队列
        </button>
      </section>
    ) : null,
}));

describe("/data-manager queue panel host", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    usePanelStore.setState(usePanelStore.getInitialState(), true);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("lazy loads the QueuePanel on the manager route and resets queue state when closed", async () => {
    await act(async () => root.render(<DataManagerPage />));

    await act(async () => usePanelStore.getState().openPanel("queue"));
    await act(async () => {
      await vi.waitFor(() =>
        expect(container.querySelector('[data-testid="loaded-queue-panel"]')).not.toBeNull()
      );
    });

    expect(container.querySelector('[role="dialog"][aria-label="接着放"]')).not.toBeNull();

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[aria-label="关闭队列"]')?.click();
    });

    expect(usePanelStore.getState().panels.queue).toBe(false);
    expect(container.querySelector('[data-testid="loaded-queue-panel"]')).toBeNull();
  });

  it("returns to the main page only when something switches to another view", async () => {
    // 上次停在播放页：直接打开曲库时不能被带走
    useUiShellStore.setState({ currentView: "player" });
    await act(async () => root.render(<DataManagerPage />));
    await act(async () => setHydrationStatus("ready"));
    expect(mocks.push).not.toHaveBeenCalled();
    expect(useUiShellStore.getState().currentView).toBe("home");

    await act(async () => useUiShellStore.getState().setCurrentView("visualization"));
    expect(mocks.push).toHaveBeenCalledWith("/");
  });
});
