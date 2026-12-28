/* eslint-disable @typescript-eslint/no-explicit-any */
// 测试桩（React/Store mock、部分状态对象）用宽松类型是刻意的，收紧只会引入与被测逻辑无关的噪音
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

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
  it("renders performance preset controls and their current budget", async () => {
    const { visualRuntime } = await import("@/runtime/visualRuntime");
    const { VisualSettingsPanel } = await import("./VisualSettings");

    // S6-8c：性能档唯一 owner 是 runtime；面板读取其只读投影。
    visualRuntime.setQuality("medium");

    const html = renderToStaticMarkup(
      <VisualSettingsPanel isOpen={true} onClose={() => undefined} />
    );

    expect(html).toContain("可视化的画质");
    expect(html).toContain("最好看");
    expect(html).toContain("均衡");
    expect(html).toContain("省电");
    expect(html).toMatch(/现在每秒最多 \d+ 帧/);
    expect(html).toContain("粒子最多");
  });
});
