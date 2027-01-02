import { beforeEach, describe, expect, it } from "vitest";
import { useRecommendationStore } from "@/store/recommendationStore";
import type { Song } from "@/types/song";
import { rejectRecommendation } from "./rejectActions";

const song: Song = { id: "a", title: "甲", artist: "某人", duration: 200, source: "local" };

describe("不推了", () => {
  beforeEach(() => useRecommendationStore.setState({ negativeFeedback: [] }));

  it("只不推这首时不连累这位歌手", () => {
    rejectRecommendation(song, "song");
    expect(useRecommendationStore.getState().negativeFeedback).toMatchObject([
      { songId: "a", artist: "" },
    ]);
  });

  it("同一首改成不推歌手，只留最后一次", () => {
    rejectRecommendation(song, "song");
    rejectRecommendation(song, "artist");
    expect(useRecommendationStore.getState().negativeFeedback).toMatchObject([
      { songId: "a", artist: "某人" },
    ]);
  });
});
