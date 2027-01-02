import { describe, expect, it } from "vitest";
import { pickLyricCandidate } from "./matchLyricCandidate";

const song = (id: number, name: string, artist: string, seconds = 200) => ({
  id,
  name,
  artists: [{ name: artist }],
  duration: seconds * 1000,
});

describe("pickLyricCandidate", () => {
  it("rejects a first hit that is a different song", () => {
    const hits = [song(1, "Slow Jam", "Usher"), song(2, "90s Love", "TestBand")];
    expect(pickLyricCandidate(hits, { title: "Slow90", artist: "TestArtist" })).toBeUndefined();
  });

  it("rejects the right title by the wrong artist", () => {
    expect(
      pickLyricCandidate([song(1, "Hello", "Lionel Richie")], { title: "Hello", artist: "Adele" })
    ).toBeUndefined();
  });

  it("skips a wrong first hit and picks the matching one", () => {
    const hits = [song(1, "晴天", "翻唱歌手"), song(2, "晴天", "周杰伦")];
    expect(pickLyricCandidate(hits, { title: "晴天", artist: "周杰伦 Jay Chou" })?.id).toBe(2);
  });

  it("ignores case, punctuation and featured artists", () => {
    const hits = [song(1, "Don't Stop", "The Band")];
    expect(
      pickLyricCandidate(hits, { title: "dont stop", artist: "Guest feat. the band" })?.id
    ).toBe(1);
  });

  it("prefers the exact version, then the closest duration", () => {
    const hits = [song(1, "晴天 (Live)", "周杰伦"), song(2, "晴天", "周杰伦", 300)];
    expect(pickLyricCandidate(hits, { title: "晴天", artist: "周杰伦" })?.id).toBe(2);
    expect(pickLyricCandidate(hits, { title: "晴天(Live)", artist: "周杰伦" })?.id).toBe(1);

    const same = [song(3, "A Song", "Band", 100), song(4, "A Song", "Band", 201)];
    expect(pickLyricCandidate(same, { title: "A Song", artist: "Band", duration: 200 })?.id).toBe(
      4
    );
  });

  it("needs a matching duration when the artist is unknown", () => {
    const hits = [song(1, "Hello", "Adele", 295)];
    const target = { title: "Hello", artist: "Unknown Artist" };
    expect(pickLyricCandidate(hits, target)).toBeUndefined();
    expect(pickLyricCandidate(hits, { ...target, duration: 180 })).toBeUndefined();
    expect(pickLyricCandidate(hits, { ...target, duration: 296 })?.id).toBe(1);
  });

  it("handles missing results", () => {
    expect(pickLyricCandidate(undefined, { title: "x" })).toBeUndefined();
    expect(pickLyricCandidate([], { title: "" })).toBeUndefined();
  });
});
