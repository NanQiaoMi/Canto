import { describe, expect, it } from "vitest";
import type { Song } from "@/types/song";
import { arrangeResults, blockOf, hasQualityMarks } from "./webSearch";

const nobody = { netease: false, qq: false, kugou: false, kuwo: false, lx: false };
const song = (id: string, more: Partial<Song> = {}): Song => ({
  id,
  title: id,
  artist: "",
  duration: 0,
  source: "netease",
  format: "mp3",
  ...more,
});

describe("blockOf", () => {
  it("lets one login or one LX script open the all-platform search", () => {
    expect(blockOf("all", "songs", nobody)).toBe("login");
    expect(blockOf("all", "songs", { ...nobody, kuwo: true })).toBeNull();
    expect(blockOf("all", "songs", { ...nobody, lx: true })).toBeNull();
    expect(blockOf("lx_custom", "songs", nobody)).toBe("lx");
  });

  it("only searches playlists where the server can", () => {
    expect(blockOf("all", "playlists", { ...nobody, lx: true, kugou: true })).toBe("login");
    expect(blockOf("all", "playlists", { ...nobody, qq: true })).toBeNull();
    expect(blockOf("kuwo", "playlists", { ...nobody, kuwo: true })).toBe("no-playlists");
    expect(blockOf("migu", "songs", { ...nobody, lx: true })).toBe("closed");
  });
});

describe("arrangeResults", () => {
  const plain = song("b", { duration: 200 });
  const flac = song("a", { format: "flac", duration: 100 });
  const highRes = song("c (24bit)", { duration: 0 });
  const all = [plain, flac, highRes];

  it("filters by quality only where the result says so", () => {
    expect(arrangeResults(all, "flac", "index", "asc")).toEqual([flac, highRes]);
    expect(arrangeResults(all, "24bit", "index", "asc")).toEqual([highRes]);
    expect(hasQualityMarks([plain])).toBe(false);
    expect(hasQualityMarks(all)).toBe(true);
  });

  it("sorts without touching the original order", () => {
    expect(arrangeResults(all, "all", "duration", "desc")).toEqual([plain, flac, highRes]);
    expect(arrangeResults(all, "all", "title", "asc")).toEqual([flac, plain, highRes]);
    expect(all).toEqual([plain, flac, highRes]);
  });
});
