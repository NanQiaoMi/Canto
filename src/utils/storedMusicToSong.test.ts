import { describe, expect, it } from "vitest";
import type { StoredMusicInfo } from "@/services/localMusicStorage";
import { storedMusicToSong } from "./storedMusicToSong";

const record = {
  id: "a",
  title: "早班车",
  artist: "林",
  album: "",
  duration: 80,
  fileName: "早班车.FLAC",
} as StoredMusicInfo;

describe("storedMusicToSong", () => {
  it("keeps the format and size so tools can show them", () => {
    expect(storedMusicToSong({ ...record, fileSize: 1024 })).toMatchObject({
      format: "flac",
      fileSize: 1024,
    });
  });

  it("leaves out what the record does not say", () => {
    const song = storedMusicToSong({ ...record, fileSize: 0 });
    expect(song.fileSize).toBeUndefined();
    expect(song.addedAt).toBeUndefined();
  });
});
