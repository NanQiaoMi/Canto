import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { visualPack } from "@/lib/visualization/visualPack";
import { usePanelStore } from "@/store/panelStore";
import { AgentMessageItem } from "./AgentMessageItem";

it("要先添加可视化时给一个按钮，添加了就不再显示", async () => {
  visualPack.set(false);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const nothing = vi.fn();
  await act(async () =>
    root.render(
      <AgentMessageItem
        message={{
          id: "m",
          role: "assistant",
          content: "要先添加可视化",
          timestamp: 1,
          needsVisualPack: true,
        }}
        onPlaySong={nothing}
        onDownloadSong={nothing}
        onPlayAll={nothing}
        onAddAllToQueue={nothing}
        onOpenAISettings={nothing}
        onCopyText={nothing}
      />
    )
  );
  const add = () =>
    [...host.querySelectorAll("button")].find((b) => b.textContent === "去添加可视化");
  await act(async () => add()!.click());
  expect(usePanelStore.getState().panels.extensions).toBe(true);
  await act(async () => visualPack.set(true));
  expect(add()).toBeUndefined();
  await act(async () => root.unmount());
  host.remove();
});
