/* eslint-disable @typescript-eslint/no-explicit-any */
// 测试桩（React/Store mock、部分状态对象）用宽松类型是刻意的，收紧只会引入与被测逻辑无关的噪音
import React, { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { createRoot } from "react-dom/client";

vi.mock("framer-motion", () => ({
  motion: new Proxy(
    {},
    {
      get: (_, prop: string) => {
        return ({ children, ...props }: any) => React.createElement(prop, props, children);
      },
    }
  ),
  AnimatePresence: ({ children }: any) => <>{children}</>,
}));

describe("VisualSettingsPanel", () => {
  it("三档说的是真的帧率，自动降档时「正在用」不变", async () => {
    const { CAPPED_FPS, visualRuntime } = await import("@/runtime/visualRuntime");
    const { VisualSettingsPanel } = await import("./VisualSettings");

    visualRuntime.pickQuality("medium");
    visualRuntime.setQuality("low");

    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement("div");
    const root = createRoot(container);
    act(() => root.render(<VisualSettingsPanel isOpen={true} onClose={() => undefined} />));

    const html = container.innerHTML;
    expect(html).toContain("可视化的画质");
    expect(html).toContain("最好看");
    expect(html).toContain("均衡");
    expect(html).toContain("省电");
    expect(html).toContain("跟着屏幕全速画");
    expect(html).toContain(`每秒最多 ${CAPPED_FPS} 帧`);
    expect(html).toMatch(/aria-label="用均衡" aria-pressed="true"/);
    expect(html).toContain("先画粗一点");
    // 旧界面的磨砂、阴影调了没有变化，不摆出来
    expect(html).not.toMatch(/磨砂|阴影|立体感|恢复默认/);

    act(() => {
      root.unmount();
      visualRuntime.pickQuality("high");
    });
  });
});
