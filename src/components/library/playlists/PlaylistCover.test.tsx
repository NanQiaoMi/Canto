import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";
import { createPlaceholderCover } from "@/utils/placeholderCover";
import { PlaylistCover, playlistCovers } from "./PlaylistCover";

vi.mock("@/components/shared/ui/CoverImage", () => ({
  CoverImage: ({ src, sizes, priority }: { src: string; sizes?: string; priority?: boolean }) => (
    <i data-testid="cover" data-src={src} data-sizes={sizes} data-priority={String(priority)} />
  ),
}));

const songs = (...covers: (string | undefined)[]) =>
  covers.map((cover, i) => ({ id: String(i), title: `歌${i}`, artist: "人", cover }) as Song);

describe("playlistCovers", () => {
  it("歌单自己有封面就只用它", () => {
    expect(playlistCovers({ cover: "/own.jpg", songs: songs("/a", "/b", "/c", "/d") })).toEqual([
      "/own.jpg",
    ]);
  });

  it("默认封面不算数，从歌里凑四张不重复的", () => {
    expect(
      playlistCovers({
        cover: "/default-cover.svg",
        songs: songs("/a", "/a", undefined, "/default-cover.png", "/b", "/c", "/d", "/e"),
      })
    ).toEqual(["/a", "/b", "/c", "/d"]);
  });

  it("占位图不算封面；不够四张只用第一张", () => {
    const placeholder = createPlaceholderCover("歌", "人");
    expect(playlistCovers({ songs: songs(placeholder, "/a", "/b", "/c") })).toEqual(["/a"]);
    expect(playlistCovers({ songs: songs("/a") })).toEqual(["/a"]);
  });

  it("一张都没有就是空的", () => {
    expect(playlistCovers({ songs: [] })).toEqual([]);
    expect(playlistCovers({ songs: songs(undefined, createPlaceholderCover("歌")) })).toEqual([]);
  });

  it("凑够四张就不再往后看", () => {
    const list = songs("/a", "/b", "/c", "/d", "/e");
    const read = vi.fn(() => "/e");
    Object.defineProperty(list[4], "cover", { get: read });
    playlistCovers({ songs: list });
    expect(read).not.toHaveBeenCalled();
  });
});

function draw(element: ReactElement) {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(element);
  const root = host.firstElementChild as HTMLElement;
  return { root, covers: [...root.querySelectorAll<HTMLElement>('[data-testid="cover"]')] };
}

describe("PlaylistCover", () => {
  it("没有图时画一张空唱片", () => {
    const { root, covers } = draw(<PlaylistCover covers={[]} className="w-10" />);
    expect(root.dataset.cover).toBe("blank");
    expect(root.getAttribute("aria-hidden")).toBe("true");
    expect(root.classList.contains("w-10")).toBe(true);
    expect(root.querySelector('[data-empty-art="record"]')).not.toBeNull();
    expect(covers).toHaveLength(0);
  });

  it("一张图铺满", () => {
    const { root, covers } = draw(<PlaylistCover covers={["/a"]} sizes="200px" priority />);
    expect(root.dataset.cover).toBe("single");
    expect(covers).toHaveLength(1);
    expect(covers[0].dataset).toMatchObject({ src: "/a", sizes: "200px", priority: "true" });
  });

  it("四张图拼格，每张只要一半大小", () => {
    const { root, covers } = draw(
      <PlaylistCover covers={["/a", "/b", "/c", "/d"]} sizes="(max-width: 640px) 50vw, 200px" />
    );
    expect(root.dataset.cover).toBe("four");
    expect(covers.map((cover) => cover.dataset.src)).toEqual(["/a", "/b", "/c", "/d"]);
    expect(covers[0].dataset.sizes).toBe("(max-width: 640px) 25vw, 100px");
  });
});
