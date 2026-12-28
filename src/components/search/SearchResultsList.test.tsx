import React, { act } from "react";
import type { ImgHTMLAttributes } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";
import {
  formatSearchDuration,
  getSearchSourceLabel,
  SearchProviderStatusBar,
  SearchResultsList,
} from "./SearchResultsList";

type MockImageProps = ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean };

vi.mock("next/image", () => ({
  default: ({ fill: _fill, ...props }: MockImageProps) => <img {...props} />,
}));

function makeSong(overrides: Partial<Song> = {}): Song {
  return {
    id: "song-1",
    title: "晴天",
    artist: "周杰伦",
    album: "叶惠美",
    duration: 269,
    cover: "https://example.com/cover.jpg",
    source: "local",
    ...overrides,
  };
}

describe("SearchResultsList", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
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

  it("formats duration and normalizes source labels consistently", () => {
    expect(formatSearchDuration(269)).toBe("4:29");
    expect(formatSearchDuration(0)).toBe("--:--");
    expect(formatSearchDuration(NaN)).toBe("--:--");

    expect(getSearchSourceLabel("wy")).toBe("网易云");
    expect(getSearchSourceLabel("tx")).toBe("QQ 音乐");
    expect(getSearchSourceLabel("kg")).toBe("酷狗");
    expect(getSearchSourceLabel("kw")).toBe("酷我");
    expect(getSearchSourceLabel("lx")).toBe("洛雪源");
    expect(getSearchSourceLabel("upload")).toBe("本地");
  });

  it("renders compact variant actions and alternate source drawer", async () => {
    const onPlay = vi.fn();
    const onAddNext = vi.fn();
    const onAddToQueue = vi.fn();
    const altSong = makeSong({ id: "ne-1", source: "netease" });
    const primarySong = makeSong({ alternateSources: [altSong] });

    await act(async () => {
      root.render(
        <SearchResultsList
          songs={[primarySong]}
          variant="compact"
          onPlay={onPlay}
          onAddNext={onAddNext}
          onAddToQueue={onAddToQueue}
        />
      );
    });

    expect(container.textContent).toContain("晴天");
    expect(container.textContent).toContain("4:29");

    const addNextBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "下一首放"
    );
    const addQueueBtn = container.querySelector('button[title="加到接着放的最后"]');
    await act(async () => {
      addNextBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      addQueueBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onAddNext).toHaveBeenCalledWith(primarySong);
    expect(onAddToQueue).toHaveBeenCalledWith(primarySong);
    expect(onPlay).not.toHaveBeenCalled();

    const altBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("+1 备用源")
    );
    expect(altBtn).toBeDefined();
    await act(async () => {
      altBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const drawer = container.querySelector('[data-testid="search-alternate-sources"]');
    expect(drawer?.textContent).toContain("《晴天》备用音源");
    const altPlayBtn = Array.from(drawer?.querySelectorAll("button") ?? []).find((b) =>
      b.textContent?.includes("网易云")
    );
    await act(async () => {
      altPlayBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onPlay).toHaveBeenCalledWith(altSong);
  });

  it("renders table variant with sort, selection, download, artist filter, and alternate sources", async () => {
    const onPlay = vi.fn();
    const onAddNext = vi.fn();
    const onAddToQueue = vi.fn();
    const onDownload = vi.fn();
    const onArtistClick = vi.fn();
    const onContextMenu = vi.fn();
    const onToggleSelect = vi.fn();
    const onToggleSelectAll = vi.fn();
    const onSortToggle = vi.fn();

    const altSong = makeSong({ id: "qq-2", source: "qq" });
    const song = makeSong({ id: "kuwo-1", source: "kuwo", alternateSources: [altSong] });

    await act(async () => {
      root.render(
        <SearchResultsList
          songs={[song]}
          variant="table"
          onPlay={onPlay}
          onAddNext={onAddNext}
          onAddToQueue={onAddToQueue}
          onDownload={onDownload}
          isSongOffline={() => false}
          onArtistClick={onArtistClick}
          onContextMenu={onContextMenu}
          selectedIds={new Set()}
          onToggleSelect={onToggleSelect}
          onToggleSelectAll={onToggleSelectAll}
          sort={{ field: "index", order: "asc", onToggle: onSortToggle }}
          showQualityBadge
        />
      );
    });

    const selectAllBtn = container.querySelector('button[title="全选"]');
    await act(async () => {
      selectAllBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onToggleSelectAll).toHaveBeenCalledTimes(1);

    const titleHeader = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("歌曲名")
    );
    await act(async () => {
      titleHeader?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onSortToggle).toHaveBeenCalledWith("title");

    const artistBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "周杰伦"
    );
    await act(async () => {
      artistBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onArtistClick).toHaveBeenCalledWith("周杰伦");

    const queueBtn = container.querySelector('button[title="加到接着放的最后"]');
    const downloadBtn = container.querySelector('button[title="离线下载"]');
    const moreBtn = container.querySelector('button[title="更多操作"]');
    await act(async () => {
      queueBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      downloadBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      moreBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onAddToQueue).toHaveBeenCalledWith(song);
    expect(onDownload).toHaveBeenCalledWith(song);
    expect(onContextMenu).toHaveBeenCalledTimes(1);
  });

  it("renders SearchProviderStatusBar states and triggers Retry and Config actions", async () => {
    const onRetry = vi.fn();
    const onOpenSourceConfig = vi.fn();

    await act(async () => {
      root.render(
        <SearchProviderStatusBar
          providerStatuses={[
            { source: "netease", label: "网易云", state: "ok", count: 3 },
            { source: "qq", label: "QQ 音乐", state: "failed", count: 0, error: "500" },
            { source: "kuwo", label: "酷我", state: "unconfigured", count: 0 },
          ]}
          onRetry={onRetry}
          onOpenSourceConfig={onOpenSourceConfig}
        />
      );
    });

    const bar = container.querySelector('[data-testid="search-provider-status"]');
    expect(bar?.textContent).toContain("网易云 3 条");
    expect(bar?.textContent).toContain("QQ 音乐 失败");
    expect(bar?.textContent).toContain("未配置 1 个");

    const retryBtn = Array.from(bar?.querySelectorAll("button") ?? []).find((b) =>
      b.textContent?.includes("重试")
    );
    await act(async () => {
      retryBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onRetry).toHaveBeenCalledTimes(1);

    await act(async () => {
      root.render(
        <SearchProviderStatusBar
          providerStatuses={[
            { source: "netease", label: "网易云", state: "unconfigured", count: 0 },
          ]}
          onRetry={onRetry}
          onOpenSourceConfig={onOpenSourceConfig}
        />
      );
    });

    expect(container.textContent).toContain("在线音源未配置");
    const configBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("配置音源")
    );
    await act(async () => {
      configBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onOpenSourceConfig).toHaveBeenCalledTimes(1);
  });
});
