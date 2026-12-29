import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRecommendationStore } from "./recommendationStore";
import { usePlaylistStore } from "./playlistStore";
import type { Song } from "@/types/song";

const songs: Song[] = [
  {
    id: "s1",
    title: "Song One",
    artist: "Artist A",
    album: "Album 1",
    cover: "/cover.png",
    duration: 200,
    source: "local",
  },
  {
    id: "s2",
    title: "Song Two",
    artist: "Artist A",
    album: "Album 1",
    cover: "/cover.png",
    duration: 180,
    source: "local",
  },
  {
    id: "s3",
    title: "Song Three",
    artist: "Artist B",
    album: "Album 2",
    cover: "/cover.png",
    duration: 220,
    source: "local",
  },
];

const createContext = () => ({
  recentSongs: [],
  topArtists: ["Artist A"],
  topGenres: [],
  skippedSongIds: new Set<string>(),
});

const createInputs = () => ({
  songs,
  emotion: { x: 0, y: 0 },
});

describe("recommendationStore", () => {
  beforeEach(() => {
    localStorage.clear();
    useRecommendationStore.setState({
      playHistory: [],
      recommendations: [],
      dismissedSongIds: [],
      lastGeneratedAt: 0,
      lastGeneratedDate: "",
      onlineSupplementEnabled: true,
      isLoading: false,
      negativeFeedback: [],
    });
    usePlaylistStore.setState({ songs });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("recordPlay should record a new song", () => {
    useRecommendationStore.getState().recordPlay(songs[0]);

    const history = useRecommendationStore.getState().playHistory;
    expect(history).toHaveLength(1);
    expect(history[0].songId).toBe("s1");
    expect(history[0].playCount).toBe(1);
  });

  it("recordPlay should increment play count for existing song", () => {
    const store = useRecommendationStore.getState();
    store.recordPlay(songs[0]);
    store.recordPlay(songs[0]);

    const history = useRecommendationStore.getState().playHistory;
    expect(history).toHaveLength(1);
    expect(history[0].playCount).toBe(2);
  });

  it("getRecommendations should return empty array when playHistory is empty", () => {
    const result = useRecommendationStore.getState().getRecommendations(createInputs());
    expect(result).toEqual([]);
  });

  it("getRecommendations should return recommendations based on play history", () => {
    const store = useRecommendationStore.getState();
    store.recordPlay(songs[0]);

    const result = useRecommendationStore.getState().getRecommendations(createInputs());
    expect(result.length).toBeGreaterThan(0);
    result.forEach((song) => {
      expect(song.id).toBeDefined();
      expect(song.title).toBeDefined();
      expect(song.artist).toBeDefined();
    });
  });

  it("getFavoriteArtists should return sorted artist counts", () => {
    const store = useRecommendationStore.getState();
    store.recordPlay(songs[0]);
    store.recordPlay(songs[0]);
    store.recordPlay(songs[2]);

    const artists = useRecommendationStore.getState().getFavoriteArtists();
    expect(artists).toHaveLength(2);
    expect(artists[0].artist).toBe("Artist A");
    expect(artists[0].playCount).toBe(2);
    expect(artists[1].artist).toBe("Artist B");
    expect(artists[1].playCount).toBe(1);
  });

  it("clearPlayHistory should clear all records", () => {
    const store = useRecommendationStore.getState();
    store.recordPlay(songs[0]);
    store.clearPlayHistory();

    expect(useRecommendationStore.getState().playHistory).toHaveLength(0);
  });

  it("refreshRecommendations stores explainable recommendations", () => {
    const store = useRecommendationStore.getState();
    store.refreshRecommendations(usePlaylistStore.getState().songs, createContext());

    const recommendations = useRecommendationStore.getState().recommendations;
    expect(recommendations.length).toBeGreaterThan(0);
    expect(recommendations[0].song.id).toBeDefined();
    expect(recommendations[0].reasons.length).toBeGreaterThan(0);
    expect(useRecommendationStore.getState().lastGeneratedAt).toBeGreaterThan(0);
  });

  it("dismissRecommendation removes a song from stored recommendations", () => {
    const store = useRecommendationStore.getState();
    store.refreshRecommendations(usePlaylistStore.getState().songs, createContext());

    const firstId = useRecommendationStore.getState().recommendations[0].song.id;
    store.dismissRecommendation(firstId);

    expect(useRecommendationStore.getState().dismissedSongIds).toContain(firstId);
    expect(
      useRecommendationStore.getState().recommendations.some((item) => item.song.id === firstId)
    ).toBe(false);
  });

  it("removes dismissed songs from active recommendations", () => {
    const store = useRecommendationStore.getState();
    store.refreshRecommendations(usePlaylistStore.getState().songs, createContext());

    store.dismissRecommendation("s1");

    expect(
      useRecommendationStore.getState().recommendations.map((item) => item.song.id)
    ).not.toContain("s1");
  });

  it("filters negative-feedback artists when fallback recommendations are generated", () => {
    const store = useRecommendationStore.getState();
    store.recordPlay(songs[2]);
    store.addNegativeFeedback(songs[0]);

    const result = store.getRecommendations(createInputs());

    expect(result.length).toBeGreaterThan(0);
    expect(result.some((song) => song.artist === "Artist A")).toBe(false);
  });

  it("invalidates cached daily recommendations when the local calendar date changes", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 22, 0, 0));

    const store = useRecommendationStore.getState();
    store.recordPlay(songs[0]);
    store.refreshRecommendations([songs[0]], createContext());

    // Same day returns cached batch (only s1)
    expect(useRecommendationStore.getState().lastGeneratedDate).toBe("2026-12-08");
    const sameDay = useRecommendationStore.getState().getRecommendations(createInputs());
    expect(sameDay.map((s) => s.id)).toEqual(["s1"]);

    // Next calendar day invalidates stale cache and generates from fresh inputs
    vi.setSystemTime(new Date(2026, 11, 9, 8, 0, 0));
    const nextDay = useRecommendationStore.getState().getRecommendations(createInputs());
    expect(nextDay.length).toBe(3);
    expect(useRecommendationStore.getState().recommendations).toEqual([]);
  });

  it("supplements online candidates when local library has < 20 songs and toggle is enabled", async () => {
    const searchOnline = vi.fn().mockResolvedValue({
      all: [
        {
          id: "online-netease-1",
          title: "Online Track",
          artist: "Artist A",
          album: "Album 1",
          duration: 215,
          source: "netease",
        },
      ],
    });

    const result = await useRecommendationStore
      .getState()
      .refreshRecommendationsWithOnline(songs, createContext(), { searchOnline });

    expect(searchOnline).toHaveBeenCalled();
    const onlineItem = result.find((item) => item.song.id === "online-netease-1");
    expect(onlineItem).toBeDefined();
    expect(onlineItem?.song.source).toBe("netease");
    expect(onlineItem?.reasons[0]?.label).toContain("也是 Artist A 的歌");
  });

  it("skips online candidate supplementation when toggle is turned off", async () => {
    const searchOnline = vi.fn();
    useRecommendationStore.getState().setOnlineSupplementEnabled(false);

    const result = await useRecommendationStore
      .getState()
      .refreshRecommendationsWithOnline(songs, createContext(), { searchOnline });

    expect(searchOnline).not.toHaveBeenCalled();
    expect(result.every((item) => item.song.source === "local")).toBe(true);
  });
});
