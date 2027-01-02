import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLyricsCoverStore } from "@/store/lyricsCoverStore";
import type { Song } from "@/types/song";
import { SongEditSheet } from "./SongEditSheet";

const editSongs = vi.hoisted(() => vi.fn((songs: unknown[]) => songs.length));
vi.mock("@/store/actions/songEditActions", () => ({ editSongs }));
const saveBlob = vi.hoisted(() => vi.fn());
vi.mock("@/components/audio/AudioTool", () => ({ saveBlob }));

const song: Song = {
  id: "secret-id",
  title: "周杰伦",
  artist: "晴天",
  album: "未知专辑",
  duration: 269,
  source: "local",
  audioUrl: "stored://secret-id",
};

describe("SongEditSheet", () => {
  let root: Root;
  let host: HTMLDivElement;
  const onClose = vi.fn();
  const button = (text: string) =>
    [...document.querySelectorAll("button")].find((b) => b.textContent === text)!;
  const click = (text: string) => act(async () => button(text).click());
  const field = (label: string) =>
    [...document.querySelectorAll("label")]
      .find((l) => l.textContent!.startsWith(label))!
      .querySelector("input")!;
  const type = (box: HTMLInputElement | HTMLTextAreaElement, value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), "value")!.set!.call(box, value);
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
  const open = (songs: Song[]) =>
    act(async () => root.render(<SongEditSheet songs={songs} onClose={onClose} />));

  beforeEach(() => {
    editSongs.mockClear();
    onClose.mockClear();
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  it("歌名歌手一点就对调；不显示编号和地址；没动的「未知专辑」不改", async () => {
    await open([song]);
    expect(document.body.textContent).not.toContain("secret-id");
    expect(field("专辑").value).toBe("");
    expect(button("保存").disabled).toBe(true);
    await click("歌名歌手对调");
    expect([field("歌名").value, field("歌手").value]).toEqual(["晴天", "周杰伦"]);
    await click("保存");
    const edit = (editSongs.mock.calls[0] as unknown as [Song[], () => object])[1]();
    expect(edit).toEqual({ title: "晴天", artist: "周杰伦", cover: undefined, duration: 269 });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("歌名空着、歌词没有时间都存不了，并写明怎么改", async () => {
    await open([song]);
    await type(field("歌名"), " ");
    await type(document.querySelector("textarea")!, "没有时间的歌词");
    await click("保存");
    expect(editSongs).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("歌名要填");
    expect(document.body.textContent).toContain("每行前面要有时间");
    expect(field("歌名").getAttribute("aria-invalid")).toBe("true");
  });

  it("有歌词才能存成文件，存的是框里现在的内容，文件名去掉系统不认的字符", async () => {
    await open([{ ...song, title: "晴天?" }]);
    expect(button("存成歌词文件")).toBeUndefined();
    await type(document.querySelector("textarea")!, "[00:01.00]故事的小黄花");
    await click("存成歌词文件");
    const [blob, name] = saveBlob.mock.calls[0] as [Blob, string];
    expect(name).toBe("晴天_.lrc");
    expect(blob.size).toBe(new TextEncoder().encode("[00:01.00]故事的小黄花").length);
  });

  it("收掉的面板里存过的歌词和封面，问了才用，保存才算数", async () => {
    const old = useLyricsCoverStore.getState();
    old.importLRC(song.id, "[00:01.00]以前存的一句");
    old.importCoverImage(song.id, "data:image/png;base64,AAAA", "png");
    await open([song]);
    expect(document.body.textContent).toContain("以前给这首存过歌词和封面");
    expect(document.querySelector("textarea")!.value).toBe("");
    await click("现在用上");
    expect(document.querySelector("textarea")!.value).toBe("[00:01.00]以前存的一句");
    expect(document.body.textContent).not.toContain("以前给这首存过");
    await click("保存");
    const edit = (editSongs.mock.calls[0] as unknown as [Song[], () => object])[1]();
    expect(edit).toMatchObject({
      lyrics: "[00:01.00]以前存的一句",
      cover: "data:image/png;base64,AAAA",
    });
    old.clearAll();
  });

  it("改了没存就关，先问一句", async () => {
    await open([song]);
    await type(field("专辑"), "叶惠美");
    await act(async () =>
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }))
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("改的还没存");
    await click("接着改");
    expect(field("专辑").value).toBe("叶惠美");
    await act(async () =>
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }))
    );
    await click("不要了");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(editSongs).not.toHaveBeenCalled();
  });

  it("几首一起改：不一样的留空，空着就不改，写明会改几首", async () => {
    await open([song, { ...song, id: "2", title: "稻香", artist: "周杰伦", album: "魔杰座" }]);
    expect(field("歌手").value).toBe("");
    expect(field("歌手").placeholder).toContain("不一样");
    await type(field("歌手"), "周杰伦");
    expect(document.body.textContent).toContain("另外 1 首本来就是这样");
    await click("改 1 首");
    const edit = (editSongs.mock.calls[0] as unknown as [Song[], () => object])[1]();
    expect(edit).toEqual({ artist: "周杰伦" });
  });
});
