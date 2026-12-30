import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

// S6-4: 身份字段 currentSong 的唯一权威是 playerStore（audioStore 只剩兼容投影）
vi.mock("@/store/playerStore", () => ({
  usePlayerStore: (selector: (state: LegacyAny) => unknown) =>
    selector({
      currentSong: {
        id: "song-1",
        title: "Poster Song",
        artist: "Poster Artist",
        album: "Poster Album",
        duration: 180,
        cover: "/default-cover.png",
        audioUrl: "/demo.mp3",
        lyrics: "[00:01.00]First line\n[00:02.00]Second line",
      },
    }),
}));

vi.mock("@/components/shared/GlassToast", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("SharePanel", () => {
  it("renders poster workflow presets and quality checks", async () => {
    const { SharePanel } = await import("./SharePanel");

    const html = renderToStaticMarkup(<SharePanel isOpen={true} onClose={() => undefined} />);

    expect(html).toContain("现成的");
    expect(html).toContain("满屏竖图");
    expect(html).toContain("存成图片");
    expect(html).toContain("存之前看一眼");
    expect(html).toContain("清晰度");
    expect(html).toContain("First line");
  });

  it("关掉再开还是上次选的样子；带几句进来不算自己调的", async () => {
    localStorage.clear();
    const { SharePanel } = await import("./SharePanel");
    const select = (host: HTMLElement) =>
      host.querySelector<HTMLSelectElement>("select[aria-label=对齐]")!;
    const open = async (then?: (host: HTMLElement) => void) => {
      const host = document.createElement("div");
      const root = createRoot(host);
      await act(async () => root.render(<SharePanel isOpen={true} onClose={() => undefined} />));
      if (then) await act(async () => then(host));
      const picked = select(host).value;
      await act(async () => root.unmount());
      return picked;
    };
    expect(await open()).toBe("left");
    expect(localStorage.getItem("canto_poster_look")).toBeNull();
    await open((host) => {
      select(host).value = "right";
      select(host).dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(await open()).toBe("right");
    localStorage.clear();
  });

  it("从全屏歌词带来的几句直接选上；别的歌的不要", async () => {
    const { SharePanel } = await import("./SharePanel");
    const { posterLines } = await import("@/lib/lyrics/pickedLines");
    const show = async (songId: string, lines: string[]) => {
      posterLines.set({ songId, lines });
      const host = document.createElement("div");
      const root = createRoot(host);
      await act(async () => root.render(<SharePanel isOpen={true} onClose={() => undefined} />));
      const html = host.innerHTML;
      await act(async () => root.unmount());
      return html;
    };

    expect(await show("song-1", ["Second line"])).toContain("清掉选的 1 行");
    // 列表里找不到的一句（同一时刻的两行并成的）当自己写的
    expect(await show("song-1", ["First line Second line"])).toContain("从歌词里选");
    expect(await show("other", ["Second line"])).not.toContain("清掉选的");
    posterLines.set(null);
  });
});
