import { describe, expect, it, vi } from "vitest";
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
});
