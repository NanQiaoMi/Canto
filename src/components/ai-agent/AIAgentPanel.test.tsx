/* eslint-disable @typescript-eslint/no-explicit-any */
// 测试桩（React/Store mock、部分状态对象）用宽松类型是刻意的，收紧只会引入与被测逻辑无关的噪音
import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { AIAgentPanel } from "./AIAgentPanel";
import { useAIAgentStore } from "@/store/useAIAgentStore";
import { useAIStore } from "@/store/aiStore";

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

vi.mock("next/image", () => ({
  default: ({ src, alt, ...props }: any) => <img src={src} alt={alt} {...props} />,
}));

describe("AIAgentPanel", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.clearAllMocks();
    useAIAgentStore.getState().clearMessages();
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

  it("renders nothing when isOpen is false", async () => {
    await act(async () => {
      root.render(<AIAgentPanel isOpen={false} onClose={() => undefined} />);
    });
    expect(container.innerHTML).toBe("");
  });

  it("renders AIAgentPanel with a greeting and questions to start from when open", async () => {
    await act(async () => {
      root.render(<AIAgentPanel isOpen={true} onClose={() => undefined} />);
    });

    expect(container.textContent).toContain("AI 找歌");
    expect(container.textContent).toContain("只记得一句歌词");
    expect(container.textContent).toContain("聊过的");
    expect(container.textContent).toContain("按回车发送，Shift 加回车换行");
  });

  it("renders user messages and assistant song results", async () => {
    useAIAgentStore.setState({
      messages: [
        {
          id: "msg_user",
          role: "user",
          content: "我想听晴天",
          timestamp: 1000,
        },
        {
          id: "msg_assistant",
          role: "assistant",
          content: "找到以下歌曲：",
          timestamp: 2000,
          songResults: [
            {
              song: {
                id: "song_jay",
                title: "晴天",
                artist: "周杰伦",
                album: "叶惠美",
                duration: 269,
                source: "netease",
              },
              source: "netease",
              canPlay: true,
              canDownload: true,
            },
          ],
        },
      ],
    });

    await act(async () => {
      root.render(<AIAgentPanel isOpen={true} onClose={() => undefined} />);
    });

    expect(container.textContent).toContain("我想听晴天");
    expect(container.textContent).toContain("找到以下歌曲：");
    expect(container.textContent).toContain("晴天");
    expect(container.textContent).toContain("周杰伦");
    expect(container.textContent).toContain("叶惠美");
    expect(container.textContent).toContain("网易云");
  });

  it("swaps the sheet for past conversations and comes back on Escape", async () => {
    const onClose = vi.fn();
    await act(async () => {
      root.render(<AIAgentPanel isOpen={true} onClose={onClose} />);
    });
    await act(async () => useAIAgentStore.getState().openSessionDrawer());
    expect(container.querySelector("h2")?.textContent).toBe("聊过的");

    await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(onClose).not.toHaveBeenCalled();
    expect(container.querySelector("h2")?.textContent).toBe("AI 找歌");
  });

  it("renders warning banner when no active AI config is available", async () => {
    useAIStore.setState({
      configs: [],
      activeConfigId: null,
      isEnabled: true,
    });

    await act(async () => {
      root.render(<AIAgentPanel isOpen={true} onClose={() => undefined} />);
    });

    expect(container.textContent).toContain("还没有填 AI 的密钥");
    expect(container.textContent).toContain("打开 AI 设置");
  });
});
