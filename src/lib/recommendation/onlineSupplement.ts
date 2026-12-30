import type { Song } from "@/types/song";
import { formatArtist } from "@/lib/library/artistName";
import { SEARCH_PROVIDER_LABELS, isLocalSong, normalizeTrackKey } from "@/lib/search/onlineSearch";
import { LX_PLATFORM_LABELS } from "@/lib/sources/lx/protocol";
import { parseLxSongRef } from "@/lib/sources/lx/songId";
import { isLowQualityOrNoiseTrack } from "@/utils/recommendationLogic";
import { multiSourceResolver } from "@/services/MultiSourceResolver";

export const MIN_LOCAL_RECOMMENDATION_CANDIDATES = 20;
const DEFAULT_MAX_QUERIES = 3;

export type OnlineSupplementMatchKind = "artist" | "album";

export interface OnlineSupplementSeed {
  query: string;
  kind: OnlineSupplementMatchKind;
  label: string;
}

export interface OnlineSupplementCandidate {
  song: Song;
  matchKind: OnlineSupplementMatchKind;
  seedLabel: string;
  sourceLabel: string;
  reasonLabel: string;
}

export type OnlineSearchPort = (
  keywords: string,
  options?: { signal?: AbortSignal }
) => Promise<{ all?: Song[] }>;

const IGNORED_META = new Set([
  "",
  "未知歌手",
  "未知艺术家",
  "未知专辑",
  "unknown",
  "unknown artist",
]);

function cleanMeta(value?: string): string {
  const trimmed = (value || "").trim();
  if (!trimmed || IGNORED_META.has(trimmed.toLowerCase())) return "";
  return trimmed;
}

export function isOnlineRecommendationSong(song: Pick<Song, "source">): boolean {
  const src = (song.source || "").trim().toLowerCase();
  return src.length > 0 && src !== "local" && src !== "upload" && src !== "recommendation";
}

/** 洛雪接口取的歌，编号里写着原来是哪个平台的 */
export function getSongSourceLabel(song: Pick<Song, "id" | "source">): string | null {
  const platform = parseLxSongRef(song.id, song.source)?.platform;
  return platform ? LX_PLATFORM_LABELS[platform] : getRecommendationSourceLabel(song.source);
}

export function getRecommendationSourceLabel(source?: string): string | null {
  const trimmed = (source || "").trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower === "local" || lower === "upload" || lower === "recommendation") {
    return null;
  }
  return SEARCH_PROVIDER_LABELS[lower] || SEARCH_PROVIDER_LABELS[trimmed] || trimmed;
}

export function buildOnlineSupplementSeeds(params: {
  localSongs: Song[];
  topArtists?: string[];
  recentSongs?: Song[];
  maxQueries?: number;
}): OnlineSupplementSeed[] {
  const maxQueries = params.maxQueries ?? DEFAULT_MAX_QUERIES;
  const artistSeeds: OnlineSupplementSeed[] = [];
  const albumSeeds: OnlineSupplementSeed[] = [];
  const seenArtists = new Set<string>();
  const seenAlbums = new Set<string>();

  const pushArtist = (raw?: string) => {
    const artist = cleanMeta(raw);
    if (!artist) return;
    const key = artist.toLowerCase();
    if (seenArtists.has(key)) return;
    seenArtists.add(key);
    artistSeeds.push({ query: artist, kind: "artist", label: artist });
  };

  const pushAlbum = (rawAlbum?: string, rawArtist?: string) => {
    const album = cleanMeta(rawAlbum);
    if (!album) return;
    const key = album.toLowerCase();
    if (seenAlbums.has(key)) return;
    seenAlbums.add(key);
    const artist = cleanMeta(rawArtist);
    const query = artist ? `${artist} ${album}` : album;
    albumSeeds.push({ query, kind: "album", label: album });
  };

  for (const artist of params.topArtists || []) {
    pushArtist(artist);
  }
  for (const song of params.recentSongs || []) {
    pushArtist(song.artist);
    pushAlbum(song.album, song.artist);
  }
  for (const song of params.localSongs) {
    pushArtist(song.artist);
    pushAlbum(song.album, song.artist);
  }

  const seeds: OnlineSupplementSeed[] = [];
  const artistQuota = albumSeeds.length > 0 ? Math.max(1, maxQueries - 1) : maxQueries;
  seeds.push(...artistSeeds.slice(0, artistQuota));
  if (seeds.length < maxQueries && albumSeeds.length > 0) {
    seeds.push(...albumSeeds.slice(0, maxQueries - seeds.length));
  }
  return seeds.slice(0, maxQueries);
}

export interface FetchOnlineSupplementParams {
  localSongs: Song[];
  topArtists?: string[];
  recentSongs?: Song[];
  dismissedSongIds?: string[];
  negativeSongIds?: string[];
  negativeArtists?: string[];
  enabled: boolean;
  targetCandidateCount?: number;
  signal?: AbortSignal;
  searchOnline?: OnlineSearchPort;
}

export async function fetchOnlineSupplementCandidates(
  params: FetchOnlineSupplementParams
): Promise<OnlineSupplementCandidate[]> {
  if (!params.enabled) return [];

  const targetCount = params.targetCandidateCount ?? MIN_LOCAL_RECOMMENDATION_CANDIDATES;
  if (params.localSongs.length >= targetCount) return [];

  const needed = targetCount - params.localSongs.length;
  const seeds = buildOnlineSupplementSeeds({
    localSongs: params.localSongs,
    topArtists: params.topArtists,
    recentSongs: params.recentSongs,
  });
  if (seeds.length === 0) return [];

  const searchOnline: OnlineSearchPort =
    params.searchOnline ??
    ((keywords, options) => multiSourceResolver.searchOnlineMusicSegmented(keywords, options));

  const seenIds = new Set<string>([
    ...params.localSongs.map((s) => s.id),
    ...(params.dismissedSongIds || []),
    ...(params.negativeSongIds || []),
  ]);
  const seenTrackKeys = new Set<string>(
    params.localSongs.map((s) => normalizeTrackKey(s.title, s.artist))
  );
  const blockedArtists = new Set<string>(
    (params.negativeArtists || []).map((a) => a.toLowerCase().trim()).filter(Boolean)
  );

  const settled = await Promise.allSettled(
    seeds.map(async (seed) => ({
      seed,
      response: await searchOnline(seed.query, { signal: params.signal }),
    }))
  );

  if (params.signal?.aborted) return [];

  const results: OnlineSupplementCandidate[] = [];
  for (const entry of settled) {
    if (entry.status !== "fulfilled") continue;
    const { seed, response } = entry.value;
    const candidates = Array.isArray(response?.all) ? response.all : [];

    for (const song of candidates) {
      if (results.length >= needed) break;
      if (!song || !song.id || !song.title) continue;
      if (isLocalSong(song) || !isOnlineRecommendationSong(song)) continue;
      if (seenIds.has(song.id)) continue;

      const trackKey = normalizeTrackKey(song.title, song.artist);
      if (seenTrackKeys.has(trackKey)) continue;

      const artistLower = (song.artist || "").toLowerCase().trim();
      if (artistLower && blockedArtists.has(artistLower)) continue;

      if (isLowQualityOrNoiseTrack(song).isLowQuality) continue;

      const sourceLabel = getRecommendationSourceLabel(song.source) ?? song.source;
      const reasonLabel =
        seed.kind === "artist"
          ? `也是 ${formatArtist(seed.label)} 的歌`
          : `和《${seed.label}》同一张专辑`;

      seenIds.add(song.id);
      seenTrackKeys.add(trackKey);
      results.push({
        song,
        matchKind: seed.kind,
        seedLabel: seed.label,
        sourceLabel,
        reasonLabel,
      });
    }
    if (results.length >= needed) break;
  }

  return results;
}
