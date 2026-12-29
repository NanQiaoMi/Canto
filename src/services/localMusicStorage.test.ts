import "fake-indexeddb/auto";
import { describe, expect, it, vi } from "vitest";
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

  it("量过一次就记着，再算不重读音频；换了文件、删了歌都跟着变", async () => {
    const storage = await import("./localMusicStorage");
    await storage.clearAllStoredMusic();
    await storage.saveMusicFile(music("kept", 100));
    await storage.saveMusicFile(music("gone", 40));
    await storage.getStorageDetails();

    const get = vi.spyOn(IDBObjectStore.prototype, "get");
    const cursor = vi.spyOn(IDBObjectStore.prototype, "openCursor");
    await storage.saveMusicFile(music("kept", 70));
    await storage.deleteStoredMusic("gone");
    const details = await storage.getStorageDetails();

    expect(details).toMatchObject({ localMusicBytes: 70, localMusicCount: 1 });
    expect([...details.fileBytes]).toEqual([["kept", 70]]);
    expect(get).not.toHaveBeenCalled();
    expect(cursor).not.toHaveBeenCalled();
    get.mockRestore();
    cursor.mockRestore();
  });

  it("别处存进来、还没量过的，会去读一次", async () => {
    const storage = await import("./localMusicStorage");
    const { openVibeMusicDb } = await import("@/lib/storage/vibeMusicDb");
    await storage.clearAllStoredMusic();
    const db = await openVibeMusicDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(["localMusic"], "readwrite");
      tx.objectStore("localMusic").put(music("elsewhere", 25));
      tx.oncomplete = () => resolve();
    });
    expect(await storage.getStorageDetails()).toMatchObject({
      localMusicBytes: 25,
      localMusicCount: 1,
    });
  });
});
