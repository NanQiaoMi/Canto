import type { Song } from "@/types/song";
import {
  generateExplainableRecommendations,
  type RecommendationContext,
  type ScoredRecommendation,
  type SongWithPlayCount,
} from "@/utils/recommendationLogic";
import type { OnlineSupplementCandidate } from "./onlineSupplement";

export interface PlayRecord {
  songId: string;
  title: string;
  artist: string;
  playCount: number;
  lastPlayed: number;
  genres?: string[];
}

export interface NegativeFeedback {
  songId: string;
  artist?: string;
  genre?: string;
  createdAt: number;
}

function getAddedAt(song: Song): number | undefined {
  return "addedAt" in song && typeof song.addedAt === "number" ? song.addedAt : undefined;
}

export function applyNegativeFeedbackFilter(
  songs: SongWithPlayCount[],
  feedback: NegativeFeedback[]
): SongWithPlayCount[] {
  const negativeArtists = new Set(
    feedback.filter((item) => item.artist).map((item) => item.artist)
  );
  const negativeGenres = new Set(feedback.filter((item) => item.genre).map((item) => item.genre));

  return songs.filter((song) => {
    if (negativeArtists.has(song.artist)) return false;
    if (song.genre && negativeGenres.has(song.genre)) return false;
    return true;
  });
}

export function toSongsWithPlayCount(
  songs: Song[],
  playHistory: PlayRecord[]
): SongWithPlayCount[] {
  const historyMap = new Map<string, PlayRecord>();
  playHistory.forEach((record) => historyMap.set(record.songId, record));

  return songs.map((song) => {
    const record = historyMap.get(song.id);
    return {
      ...song,
      playCount: record?.playCount || song.playCount || 0,
      lastPlayedAt: record?.lastPlayed,
      addedAt: getAddedAt(song),
    };
  });
}

export function buildSupplementedRecommendations(params: {
  localSongs: Song[];
  supplemented: OnlineSupplementCandidate[];
  playHistory: PlayRecord[];
  context: RecommendationContext;
  dismissedSongIds: string[];
}): ScoredRecommendation[] {
  const reasonBySongId = new Map(params.supplemented.map((c) => [c.song.id, c.reasonLabel]));
  const mergedPool = toSongsWithPlayCount(
    [...params.localSongs, ...params.supplemented.map((c) => c.song)],
    params.playHistory
  );

  return generateExplainableRecommendations(
    mergedPool,
    params.context,
    20,
    params.dismissedSongIds
  ).map((item) => {
    const supplementReason = reasonBySongId.get(item.song.id);
    if (!supplementReason) return item;
    return {
      ...item,
      reasons: [
        { code: "artist-match" as const, label: supplementReason, weight: 20 },
        ...item.reasons,
      ],
    };
  });
}
