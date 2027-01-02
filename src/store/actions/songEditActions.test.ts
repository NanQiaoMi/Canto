import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { getStoredMusic, saveMusicFile } from "@/services/localMusicStorage";
import { usePlaylistStore } from "@/store/playlistStore";
import { storedMusicToSong } from "@/utils/storedMusicToSong";
import { editSong } from "./songEditActions";

describe("改一首歌", () => {
  it("导入的歌改完，记录里也是新的，音频不动，自动画的封面不当成真封面存", async () => {
    await saveMusicFile({
      id: "a",
      title: "旧名",
      artist: "甲",
      album: "",
      duration: 100,
      fileData: new Uint8Array([1, 2, 3]).buffer,
      fileType: "audio/mpeg",
      fileName: "a.mp3",
      addedAt: 7,
    });
    const song = storedMusicToSong((await getStoredMusic("a"))!);
    usePlaylistStore.setState({ songs: [song] });

    expect(await editSong("a", { ...song, title: "新名", lyrics: "[00:01.00]词" })).toBe(true);
    let record = (await getStoredMusic("a"))!;
    expect(record).toMatchObject({ title: "新名", lyrics: "[00:01.00]词", addedAt: 7 });
    expect(record.coverData).toBeUndefined();
    expect(record.fileData.byteLength).toBe(3);

    await editSong("a", { cover: "data:image/png;base64,a" });
    record = (await getStoredMusic("a"))!;
    expect(storedMusicToSong(record)).toMatchObject({
      title: "新名",
      cover: "data:image/png;base64,a",
    });
  });

  it("网上的歌只改这次打开里的样子，不多存一份", async () => {
    usePlaylistStore.setState({
      songs: [{ id: "n", title: "网", artist: "乙", duration: 1, source: "qq", audioUrl: "" }],
    });
    expect(await editSong("n", { title: "改" })).toBe(true);
    expect(usePlaylistStore.getState().songs[0].title).toBe("改");
    expect(await getStoredMusic("n")).toBeNull();
  });
});
