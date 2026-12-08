import { describe, expect, it } from "vitest";
import { BPM_DETECTOR_VERSION, type BPMInfo } from "@/lib/audio/bpmInfo";
import type { Song } from "@/types/song";
import {
  buildEmotionPointsFromSongs,
  estimateSongEmotion,
  getEmotionSourceLabel,
} from "./localEmotionEstimator";

function makeSong(overrides: Partial<Song> = {}): Song {
  return {
    id: "song-1",
    title: "Track 1",
    artist: "Artist",
    duration: 210,
    source: "local",
    ...overrides,
  };
}

describe("localEmotionEstimator", () => {
  it("separates high-BPM upbeat tracks from slow melancholic tracks", () => {
    const upbeat = makeSong({
      id: "upbeat-1",
      title: "阳光狂欢 Sunshine Party",
      genre: "EDM Dance",
      lyrics: "[00:05.00]阳光洒满盛夏，快乐奔跑在梦想的路上，happy smile love celebrate",
    });
    const melancholic = makeSong({
      id: "sad-1",
      title: "雨夜告别 Lonely Tear",
      genre: "Acoustic Ballad",
      lyrics: "[00:10.00]安静的深夜只剩眼泪与孤独，悲伤在沉默中消逝，sad lonely rain slow",
    });

    const fastBpm: BPMInfo = {
      songId: "upbeat-1",
      bpm: 148,
      key: "C Major",
      confidence: 0.9,
      timestamp: 1000,
      detector: BPM_DETECTOR_VERSION,
    };
    const slowBpm: BPMInfo = {
      songId: "sad-1",
      bpm: 64,
      key: "A minor",
      confidence: 0.88,
      timestamp: 1000,
      detector: BPM_DETECTOR_VERSION,
    };

    const upbeatEst = estimateSongEmotion(upbeat, { bpmInfo: fastBpm });
    const sadEst = estimateSongEmotion(melancholic, { bpmInfo: slowBpm });

    expect(upbeatEst.source).toBe("local");
    expect(sadEst.source).toBe("local");
    expect(upbeatEst.x).toBeGreaterThan(0.35);
    expect(upbeatEst.y).toBeGreaterThan(0.35);
    expect(sadEst.x).toBeLessThan(-0.35);
    expect(sadEst.y).toBeLessThan(-0.35);
  });

  it("uses trusted PR-14 detector BPM and ignores legacy untrusted BPM records", () => {
    const baseSong = makeSong({ id: "bpm-check", title: "Instrumental Piece" });
    const trustedHigh: BPMInfo = {
      songId: "bpm-check",
      bpm: 165,
      confidence: 0.85,
      timestamp: 1000,
      detector: BPM_DETECTOR_VERSION,
    };
    const trustedLow: BPMInfo = {
      songId: "bpm-check",
      bpm: 62,
      confidence: 0.85,
      timestamp: 1000,
      detector: BPM_DETECTOR_VERSION,
    };
    const legacyFake: BPMInfo = {
      songId: "bpm-check",
      bpm: 175,
      confidence: 0.99,
      timestamp: 1000,
    };

    const highEst = estimateSongEmotion(baseSong, { bpmInfo: trustedHigh });
    const lowEst = estimateSongEmotion(baseSong, { bpmInfo: trustedLow });
    const legacyEst = estimateSongEmotion(baseSong, { bpmInfo: legacyFake });
    const noBpmEst = estimateSongEmotion(baseSong);

    expect(highEst.y).toBeGreaterThan(lowEst.y + 0.4);
    expect(legacyEst).toEqual(noBpmEst);
  });

  it("shifts valence by musical mode (major vs minor) and energy by loudness", () => {
    const majorEst = estimateSongEmotion(
      makeSong({ id: "mode-a", title: "Etude", key: "G Major" })
    );
    const minorEst = estimateSongEmotion(
      makeSong({ id: "mode-a", title: "Etude", key: "G minor" })
    );
    expect(majorEst.x).toBeGreaterThan(minorEst.x + 0.3);

    const loudEst = estimateSongEmotion(makeSong({ id: "loud-a", title: "Track" }), {
      loudness: 0.92,
    });
    const quietEst = estimateSongEmotion(makeSong({ id: "loud-a", title: "Track" }), {
      loudness: 0.12,
    });
    expect(loudEst.y).toBeGreaterThan(quietEst.y + 0.3);
  });

  it("is deterministic and produces a non-zero fallback for minimal metadata", () => {
    const minimal = makeSong({ id: "min-42", title: "Untitled", artist: "" });
    const first = estimateSongEmotion(minimal);
    const second = estimateSongEmotion(minimal);

    expect(first).toEqual(second);
    expect(first.source).toBe("local");
    expect(Math.hypot(first.x, first.y)).toBeGreaterThan(0.05);
    expect(first.x).toBeGreaterThanOrEqual(-1);
    expect(first.x).toBeLessThanOrEqual(1);
    expect(first.y).toBeGreaterThanOrEqual(-1);
    expect(first.y).toBeLessThanOrEqual(1);
  });

  it("builds emotion points preserving saved AI coordinates while filling unsaved songs locally", () => {
    const songs = [
      makeSong({ id: "ai-song", title: "Calibrated" }),
      makeSong({ id: "local-song", title: "阳光晴天" }),
    ];
    const points = buildEmotionPointsFromSongs(songs, {
      "ai-song": { x: -0.6, y: 0.5, description: "AI 校准", source: "ai" },
    });

    const aiPoint = points.find((p) => p.id === "ai-song");
    const localPoint = points.find((p) => p.id === "local-song");

    expect(aiPoint).toMatchObject({ x: -0.6, y: 0.5, source: "ai", isTagged: true });
    expect(localPoint?.source).toBe("local");
    expect(localPoint?.isTagged).toBe(true);
    expect(localPoint!.x).toBeGreaterThan(0);
    expect(getEmotionSourceLabel("ai")).toBe("AI 校准");
    expect(getEmotionSourceLabel("local")).toBe("本地估算");
    expect(getEmotionSourceLabel("manual")).toBe("手动标记");
  });
});
