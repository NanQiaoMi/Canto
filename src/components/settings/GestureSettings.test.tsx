/* eslint-disable @typescript-eslint/no-explicit-any */
// 测试桩（framer-motion mock、React 内部快照替换）用宽松类型是刻意的，收紧只会引入与被测逻辑无关的噪音
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GestureSettings } from "./GestureSettings";
import { useGestureStore } from "@/store/gestureStore";
import { useGestureSettingsStore } from "@/store/gestureSettingsStore";
import { createDefaultGestureSettings } from "@/lib/gesture/types";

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

// renderToStaticMarkup 下 useSyncExternalStore 取的是 server 快照（getInitialState），
// 测试里临时回落到 client 快照，才能用 setState 构造被测状态。
const reactiveReact = React as unknown as {
  useSyncExternalStore: (
    subscribe: (onStoreChange: () => void) => () => void,
    getSnapshot: () => unknown,
    getServerSnapshot?: () => unknown
  ) => unknown;
};
const originalUseSyncExternalStore = reactiveReact.useSyncExternalStore;

function renderSettings(): string {
  return renderToStaticMarkup(<GestureSettings isOpen={true} onClose={() => undefined} />);
}

describe("GestureSettings", () => {
  beforeEach(() => {
    useGestureStore.getState().resetRuntime();
    useGestureSettingsStore.setState(createDefaultGestureSettings());
    reactiveReact.useSyncExternalStore = (_subscribe, getSnapshot) => getSnapshot();
  });

  afterEach(() => {
    reactiveReact.useSyncExternalStore = originalUseSyncExternalStore;
    useGestureStore.getState().resetRuntime();
  });

  it("关闭面板时不渲染内容", () => {
    const html = renderToStaticMarkup(<GestureSettings isOpen={false} onClose={() => undefined} />);

    expect(html).toBe("");
  });

  it("展示隐私说明、总开关、实时状态、滑杆、摄像头与显示开关", () => {
    const html = renderSettings();

    expect(html).toContain("隔空手势");
    for (const text of [
      "不会录制、保存或上传",
      "打开隔空手势",
      "现在的情况",
      "识别状态",
      "识别模型",
      "用哪个摄像头",
      "灵敏度",
      "光标平稳",
      "每次调音量",
      "每个手势做什么",
      "屏幕上显示什么",
      "手势小窗",
      "手指光标",
      "识别详情",
      "恢复默认",
    ]) {
      expect(html).toContain(text);
    }
  });

  it("渲染 5 个命令手势与含「什么都不做」的动作下拉", () => {
    const html = renderSettings();

    expect(html).toContain("张开手掌左滑");
    expect(html).toContain("张开手掌右滑");
    expect(html).toContain("张开手掌上滑");
    expect(html).toContain("张开手掌下滑");
    expect(html).toContain("握拳停顿");
    expect(html).toContain("下一首");
    expect(html).toContain("什么都不做");
  });

  it("实时状态渲染运行中的模型、手部与帧率", () => {
    useGestureStore.setState({
      status: "running",
      handPresent: true,
      modelReady: true,
      cameraActive: true,
      backend: "local",
      posture: "point",
      mode: "pointer",
      fps: 30,
    });
    useGestureSettingsStore.setState({ enabled: true, showHud: true });

    const html = renderSettings();

    expect(html).toContain("运行中");
    expect(html).toContain("已识别");
    expect(html).toContain("已就绪，在本机");
    expect(html).toContain("食指指向");
    expect(html).toContain("指针");
    expect(html).toContain("每秒 30 帧");
  });

  it("认出手掌时四个挥手的行都准备好，认出动作时只亮那一行", () => {
    useGestureSettingsStore.setState({ enabled: true });
    useGestureStore.setState({ status: "running", handPresent: true, posture: "open_palm" });
    const ready = renderSettings();
    expect(ready.match(/data-ready/g)).toHaveLength(4);
    expect(ready).toContain('data-pose="open_palm"');
    expect(ready).not.toContain("data-lit");

    useGestureStore.setState({ posture: "fist", dwell: { command: "fist_hold", progress: 0.5 } });
    const holding = renderSettings();
    expect(holding.match(/data-ready/g)).toHaveLength(1);
    expect(holding).toContain('data-pose="fist"');
    expect(holding).toContain('data-live="true"');
  });

  it("没打开时不假装看到了手", () => {
    useGestureStore.setState({ handPresent: true, posture: "open_palm" });
    const html = renderSettings();
    expect(html).toContain("还没打开");
    expect(html).toContain("data-idle");
  });

  it("运行错误时展示中文错误与提示", () => {
    useGestureStore.setState({
      status: "error",
      error: {
        code: "model_load_failed",
        message: "手势模型加载失败。",
        recoverable: true,
        hint: "请检查网络后重试。",
      },
    });

    const html = renderSettings();

    expect(html).toContain("运行异常");
    expect(html).toContain("手势模型加载失败。");
    expect(html).toContain("请检查网络后重试。");
  });
});
