import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { useGestureSettingsStore } from "@/store/gestureSettingsStore";
import { GestureHost } from "./GestureHost";

vi.mock("./GestureController", () => ({ GestureController: () => <i>识别</i> }));
vi.mock("./GestureFeedback", () => ({ GestureFeedback: () => <i>反馈</i> }));

it("没打开过隔空手势就什么都不挂；打开后才下载，关掉仍留着反馈", async () => {
  useGestureSettingsStore.setState({ enabled: false });
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(<GestureHost />));
  expect(host.textContent).toBe("");
  await act(async () => useGestureSettingsStore.setState({ enabled: true }));
  await vi.waitFor(async () => {
    await act(async () => undefined);
    expect(host.textContent).toBe("识别反馈");
  });
  await act(async () => useGestureSettingsStore.setState({ enabled: false }));
  expect(host.textContent).toBe("识别反馈");
  await act(async () => root.unmount());
});
