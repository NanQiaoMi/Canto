import { describe, expect, it } from "vitest";
import { CUT_LABEL_RADIUS, cutRings, isWrongSheet, pieceSeconds } from "./cutRings";

const pieces = [
  { trackNumber: 1, startTime: 0, duration: 200 },
  { trackNumber: 2, startTime: 200, duration: 100 },
  { trackNumber: 3, startTime: 300, duration: 0 },
];

describe("cutRings", () => {
  it("lays the songs from the edge inwards, as wide as they are long", () => {
    const rings = cutRings(pieces, 400);
    expect(rings.map(({ trackNumber }) => trackNumber)).toEqual([1, 2, 3]);
    expect(rings[0].radius + rings[0].width / 2).toBeCloseTo(49);
    expect(rings[2].radius - rings[2].width / 2).toBeCloseTo(CUT_LABEL_RADIUS);
    expect(rings[0].width).toBeCloseTo(rings[1].width * 2);
    expect(rings[2].width).toBeCloseTo(rings[1].width);
  });

  it("still leaves a line for a very short song", () => {
    const [intro] = cutRings([{ ...pieces[0], duration: 1 }, ...pieces.slice(1)], 90000);
    expect(intro.width).toBeGreaterThan(0.8);
  });

  it("does not invent a length for the last song", () => {
    expect(pieceSeconds(pieces[2], null)).toBeNull();
    expect(pieceSeconds(pieces[2], 400)).toBe(100);
  });

  it("notices a sheet that runs past the audio", () => {
    expect(isWrongSheet(pieces, 250)).toBe(true);
    expect(isWrongSheet(pieces, 400)).toBe(false);
    expect(isWrongSheet(pieces, null)).toBe(false);
  });
});
