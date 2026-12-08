import { create } from "zustand";
import { persist } from "zustand/middleware";
import { Song } from "@/types/song";
import {
  RecommendationContext,
  ScoredRecommendation,
  RecommendationParams,
  generateExplainableRecommendations,
  generateRecommendations,
} from "@/utils/recommendationLogic";
import { RecommendationInputSnapshot } from "@/lib/recommendation/inputs";
import { buildRecommendationCandidates } from "@/lib/recommendation/persistence";
import { formatLocalDateKey, isRecommendationCacheFresh } from "@/lib/recommendation/freshness";
import {
  MIN_LOCAL_RECOMMENDATION_CANDIDATES,
  fetchOnlineSupplementCandidates,
  type OnlineSearchPort,
} from "@/lib/recommendation/onlineSupplement";
import {
  applyNegativeFeedbackFilter,
  buildSupplementedRecommendations,
  toSongsWithPlayCount,
  type NegativeFeedback,
  type PlayRecord,
} from "@/lib/recommendation/storeHelpers";
import { writeWithPolicy } from "@/lib/storage/quotaPolicy";
import { reportStorageDegraded } from "@/lib/storage/degradedNotifier";

interface RecommendationState {
  playHistory: PlayRecord[];
  recommendations: ScoredRecommendation[];
  dismissedSongIds: string[];
  lastGeneratedAt: number;
  lastGeneratedDate?: string;
  onlineSupplementEnabled: boolean;
  isLoading: boolean;
  negativeFeedback: NegativeFeedback[];

  recordPlay: (song: Song) => void;
  getRecommendations: (inputs?: RecommendationInputSnapshot) => Song[];
  refreshRecommendations: (songs: Song[], context: RecommendationContext) => void;
  refreshRecommendationsWithOnline: (
    songs: Song[],
    context: RecommendationContext,
    options?: { signal?: AbortSignal; searchOnline?: OnlineSearchPort }
  ) => Promise<ScoredRecommendation[]>;
  setOnlineSupplementEnabled: (enabled: boolean) => void;
  dismissRecommendation: (songId: string) => void;
  clearDismissedRecommendations: () => void;
  clearPlayHistory: () => void;
  getFavoriteArtists: () => { artist: string; playCount: number }[];
  addNegativeFeedback: (song: Song) => void;
  clearNegativeFeedback: () => void;
}

export const useRecommendationStore = create<RecommendationState>()(
  persist(
    (set, get) => ({
      playHistory: [],
      recommendations: [],
      dismissedSongIds: [],
      lastGeneratedAt: 0,
      lastGeneratedDate: "",
      onlineSupplementEnabled: true,
      isLoading: false,
      negativeFeedback: [],

      recordPlay: (song) => {
        set((state) => {
          const existingIndex = state.playHistory.findIndex((record) => record.songId === song.id);
          let updatedHistory: PlayRecord[];

          if (existingIndex >= 0) {
            updatedHistory = [...state.playHistory];
            updatedHistory[existingIndex] = {
              ...updatedHistory[existingIndex],
              playCount: updatedHistory[existingIndex].playCount + 1,
              lastPlayed: Date.now(),
            };
          } else {
            updatedHistory = [
              ...state.playHistory,
              {
                songId: song.id,
                title: song.title,
                artist: song.artist,
                playCount: 1,
                lastPlayed: Date.now(),
              },
            ];
          }

          return { playHistory: updatedHistory.slice(-200) };
        });
      },

      getRecommendations: (inputs) => {
        const state = get();
        const isFresh =
          state.recommendations.length > 0 &&
          isRecommendationCacheFresh(state.lastGeneratedAt, state.lastGeneratedDate);

        if (isFresh) {
          return state.recommendations.map((recommendation) => recommendation.song);
        }

        const hadStaleCache = state.recommendations.length > 0;
        if (hadStaleCache) {
          set({ recommendations: [], lastGeneratedAt: 0, lastGeneratedDate: "" });
        }

        if (!inputs || (state.playHistory.length === 0 && !hadStaleCache)) return [];

        const songsWithCount = toSongsWithPlayCount(inputs.songs, state.playHistory);
        const filtered = applyNegativeFeedbackFilter(songsWithCount, state.negativeFeedback);
        const pool = filtered.length > 0 ? filtered : songsWithCount;
        const emotion: RecommendationParams = inputs.emotion;
        const generated = generateRecommendations(pool, { x: emotion.x, y: emotion.y }, 20);
        return generated.length > 0 ? generated : pool.slice(0, 20);
      },

      refreshRecommendations: (songs, context) => {
        const { dismissedSongIds, playHistory } = get();
        const songsWithCount = toSongsWithPlayCount(songs, playHistory);
        const now = Date.now();

        set({
          recommendations: generateExplainableRecommendations(
            songsWithCount,
            context,
            20,
            dismissedSongIds
          ),
          lastGeneratedAt: now,
          lastGeneratedDate: formatLocalDateKey(now),
        });
      },

      refreshRecommendationsWithOnline: async (songs, context, options) => {
        const {
          onlineSupplementEnabled,
          dismissedSongIds,
          negativeFeedback,
          playHistory,
          refreshRecommendations,
        } = get();

        refreshRecommendations(songs, context);
        if (!onlineSupplementEnabled || songs.length >= MIN_LOCAL_RECOMMENDATION_CANDIDATES) {
          return get().recommendations;
        }

        const supplemented = await fetchOnlineSupplementCandidates({
          localSongs: songs,
          topArtists: context.topArtists,
          recentSongs: context.recentSongs,
          dismissedSongIds,
          negativeSongIds: negativeFeedback.map((item) => item.songId),
          negativeArtists: negativeFeedback
            .map((item) => item.artist)
            .filter((artist): artist is string => Boolean(artist)),
          enabled: onlineSupplementEnabled,
          signal: options?.signal,
          searchOnline: options?.searchOnline,
        });

        if (supplemented.length === 0 || options?.signal?.aborted) {
          return get().recommendations;
        }

        const scored = buildSupplementedRecommendations({
          localSongs: songs,
          supplemented,
          playHistory,
          context,
          dismissedSongIds,
        });
        const now = Date.now();
        set({
          recommendations: scored,
          lastGeneratedAt: now,
          lastGeneratedDate: formatLocalDateKey(now),
        });
        return scored;
      },

      setOnlineSupplementEnabled: (enabled) => set({ onlineSupplementEnabled: enabled }),

      dismissRecommendation: (songId) =>
        set((state) => ({
          dismissedSongIds: state.dismissedSongIds.includes(songId)
            ? state.dismissedSongIds
            : [...state.dismissedSongIds, songId].slice(-100),
          recommendations: state.recommendations.filter((item) => item.song.id !== songId),
        })),

      clearDismissedRecommendations: () => set({ dismissedSongIds: [] }),

      clearPlayHistory: () => set({ playHistory: [] }),

      addNegativeFeedback: (song) => {
        set((state) => {
          const existing = state.negativeFeedback.find((item) => item.songId === song.id);
          if (existing) return state;

          const feedback: NegativeFeedback = {
            songId: song.id,
            artist: song.artist,
            genre: song.genre,
            createdAt: Date.now(),
          };

          return {
            negativeFeedback: [...state.negativeFeedback, feedback].slice(-200),
            recommendations: state.recommendations.filter((item) => item.song.id !== song.id),
          };
        });
      },

      clearNegativeFeedback: () => set({ negativeFeedback: [] }),

      getFavoriteArtists: () => {
        const { playHistory } = get();
        const artistCounts = new Map<string, number>();

        playHistory.forEach((record) => {
          const current = artistCounts.get(record.artist) || 0;
          artistCounts.set(record.artist, current + record.playCount);
        });

        return Array.from(artistCounts.entries())
          .map(([artist, playCount]) => ({ artist, playCount }))
          .sort((a, b) => b.playCount - a.playCount);
      },
    }),
    {
      skipHydration: true,
      name: "recommendation-storage",
      storage: {
        getItem: (name) => {
          try {
            const value = localStorage.getItem(name);
            return value ? JSON.parse(value) : null;
          } catch {
            return null;
          }
        },
        setItem: (name, value) => {
          const outcome = writeWithPolicy(buildRecommendationCandidates(value), (serialized) => {
            localStorage.setItem(name, serialized);
          });
          if (!outcome.ok) {
            reportStorageDegraded({ key: name, reason: outcome.reason });
            return;
          }
          if (outcome.degradedTo) {
            reportStorageDegraded({ key: name, reason: "quota", degradedTo: outcome.degradedTo });
          }
        },
        removeItem: (name) => localStorage.removeItem(name),
      },
    }
  )
);
