import React, { act } from "react";
import type { ImgHTMLAttributes } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore } from "@/store/queueStore";
import { useToastStore } from "@/store/toastStore";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import type { Song } from "@/types/song";
import { songMenu } from "@/lib/songMenu/songMenu";
import { LibrarySongsTab } from "./LibrarySongsTab";

const mocks = vi.hoisted(() => ({
  playQueue: vi.fn(),
  insertNext: vi.fn(),
}));

type MockImageProps = ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean };

vi.mock("next/image", () => ({
  default: ({ fill: _fill, ...props }: MockImageProps) => <img {...props} />,
}));

vi.mock("framer-motion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("framer-motion")>()),
  AnimatePresence: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  motion: new Proxy(
    {},
    {
      get:
        () =>
        ({
          children,
          whileHover: _whileHover,
          whileTap: _whileTap,
          initial: _initial,
          animate: _animate,
          exit: _exit,
          ...props
        }: Record<string, unknown> & { children?: React.ReactNode }) =>
          React.createElement("div", props, children),
    }
  ),
}));

vi.mock("@/store/audioStore", () => ({
  useAudioStore: (selector: (s: { playQueue: typeof mocks.playQueue }) => unknown) =>
    selector({ playQueue: mocks.playQueue }),
}));

vi.mock("@/store/queueStore", async (importOriginal) => {
  const { useQueueStore } = await importOriginal<typeof import("@/store/queueStore")>();
  useQueueStore.setState({ insertNext: mocks.insertNext });
  return { useQueueStore };
});

vi.mock("./LxMusicSearchTab", () => ({
  LxMusicSearchTab: () => <div data-testid="lx-search-tab">Online Search View</div>,
}));

describe("LibrarySongsTab", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    mocks.playQueue.mockClear();
    mocks.insertNext.mockClear();
    usePlaylistStore.setState({
      songs: [
        {
          id: "loc-1",
          title: "本地晴天",
          artist: "周杰伦",
          album: "叶惠美",
          cover: "https://example.com/cover.jpg",
          duration: 269,
          source: "local",
        },
        {
          id: "net-2",
          title: "稻香",
          artist: "周杰伦",
          album: "魔杰座",
          duration: 223,
          source: "netease",
        },
      ],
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

  it("filters library songs and supports play, next-up, edit, delete, and online sub-view toggle", async () => {
    const onChangeSubView = vi.fn();
    const onGoToImport = vi.fn();

    await act(async () => {
      root.render(
        <LibrarySongsTab
          subView="library"
          onChangeSubView={onChangeSubView}
          onGoToImport={onGoToImport}
        />
      );
    });

    expect(container.textContent).toContain("本地晴天");
    expect(container.textContent).toContain("稻香");

    const localFilterBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "本地"
    );
    await act(async () => {
      localFilterBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.textContent).toContain("本地晴天");
    expect(container.textContent).not.toContain("稻香");

    const playBtn = container.querySelector('button[title="播放"]');
    await act(async () => {
      playBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(mocks.playQueue).toHaveBeenCalledTimes(1);
    expect(mocks.playQueue.mock.calls[0][1]).toBe(0);

    const nextBtn = container.querySelector('button[title="下一首"]');
    await act(async () => {
      nextBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(mocks.insertNext).toHaveBeenCalledTimes(1);

    const editBtn = container.querySelector('button[title="编辑"]');
    await act(async () => {
      editBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(document.body.textContent).toContain("改信息");
    expect(document.querySelector<HTMLInputElement>("form input[data-big]")?.value).toBe(
      "本地晴天"
    );

    const deleteBtn = container.querySelector('button[title="从曲库拿掉"]');
    await act(async () => {
      deleteBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(usePlaylistStore.getState().songs.some((s) => s.id === "loc-1")).toBe(false);

    const onlineTabBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("全网搜歌")
    );
    await act(async () => {
      onlineTabBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onChangeSubView).toHaveBeenCalledWith("online");

    await act(async () => {
      root.render(
        <LibrarySongsTab
          subView="online"
          onChangeSubView={onChangeSubView}
          onGoToImport={onGoToImport}
        />
      );
    });
    expect(container.querySelector('[data-testid="lx-search-tab"]')).not.toBeNull();
  });

  it("shows the filtered songs as a wall of records and plays the one picked", async () => {
    await act(async () => {
      root.render(
        <LibrarySongsTab subView="library" onChangeSubView={vi.fn()} onGoToImport={vi.fn()} />
      );
    });
    const click = (find: (button: HTMLButtonElement) => boolean) =>
      act(async () => {
        Array.from(container.querySelectorAll("button")).find(find)!.click();
      });

    // 默认仍是列表
    expect(container.querySelector("[data-library-song-id]")).not.toBeNull();
    await click((button) => button.textContent === "唱片墙");
    expect(container.querySelector("[data-library-song-id]")).toBeNull();
    expect(container.querySelectorAll("li")).toHaveLength(2);

    await click((button) => button.getAttribute("aria-label") === "播放 稻香");
    expect(mocks.playQueue.mock.calls[0][1]).toBe(1);

    await click((button) => button.textContent === "列表");
    expect(container.querySelectorAll("[data-library-song-id]")).toHaveLength(2);
  });

  it("选几首：按顺序接着放、一起拿掉还能撤销，下载时跳过本来就在电脑上的", async () => {
    useQueueStore.setState({ queue: [], currentIndex: 0 });
    await act(async () =>
      root.render(
        <LibrarySongsTab subView="library" onChangeSubView={vi.fn()} onGoToImport={vi.fn()} />
      )
    );
    const click = (text: string) =>
      act(async () => {
        [...container.querySelectorAll("button")].find((b) => b.textContent === text)!.click();
      });

    await click("选几首");
    await click("全选");
    await click("接着放");
    expect(useQueueStore.getState().queue.map(({ id }) => id)).toEqual(["loc-1", "net-2"]);

    const addBatchDownloads = vi.fn();
    useOfflineDownloadStore.setState({ addBatchDownloads });
    await click("选几首");
    await click("全选");
    await click("下载");
    expect(addBatchDownloads.mock.calls[0][0].map(({ id }: Song) => id)).toEqual(["net-2"]);
    expect(container.textContent).toContain("另外 1 首本来就在电脑上");

    await click("选几首");
    await click("全选");
    await click("拿掉");
    expect(usePlaylistStore.getState().songs).toEqual([]);
    await act(async () => useToastStore.getState().toasts.at(-1)!.action!.run());
    expect(usePlaylistStore.getState().songs).toHaveLength(2);
  });

  it("手机上的「更多」打开这首歌的菜单，编辑和删除都在里面", async () => {
    await act(async () =>
      root.render(
        <LibrarySongsTab subView="library" onChangeSubView={vi.fn()} onGoToImport={vi.fn()} />
      )
    );
    const more = container.querySelector<HTMLButtonElement>('button[aria-label="更多 本地晴天"]')!;
    await act(async () => more.click());
    expect(songMenu.get()?.song.id).toBe("loc-1");
    expect(songMenu.get()?.options.after?.map((item) => item.label)).toEqual([
      "编辑",
      "从曲库拿掉",
    ]);
    songMenu.set(null);
  });
});
