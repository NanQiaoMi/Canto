import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import type { OfflineAudioRecord, StoredMusic } from "./localMusicStorage";

const music = (id: string, bytes: number): StoredMusic => ({
  id,
  fileData: new ArrayBuffer(bytes),
  fileType: "audio/mpeg",
  fileName: `${id}.mp3`,
  title: id,
  artist: "a",
  album: "b",
  duration: 1,
  coverData: "1234",
  lyrics: "12",
  addedAt: 1,
});

describe("localMusicStorage", () => {
  it("列清单和算占用时不带音频本体，大小照样算对", async () => {
    const storage = await import("./localMusicStorage");
    await storage.saveMusicFile(music("one", 100));
    await storage.saveMusicFile(music("two", 50));
    await storage.saveOfflineAudio({
      id: "o",
      songId: "o",
      title: "o",
      fileData: new ArrayBuffer(30),
      fileSize: 30,
      cover: "123",
    } as OfflineAudioRecord);

    const infos = await storage.getAllStoredMusicInfo();
    expect(infos.map(({ id, fileSize }) => [id, fileSize])).toEqual([
      ["one", 100],
      ["two", 50],
    ]);
    expect(infos.some((info) => "fileData" in info)).toBe(false);

    expect(await storage.getStorageDetails()).toMatchObject({
      localMusicBytes: 150,
      localMusicCount: 2,
      offlineAudioBytes: 30,
      offlineAudioCount: 1,
      coversBytes: 22,
      lyricsBytes: 8,
    });
  });
});
