// S6-12g / PR-9: store-free search types and pure helpers live here so
// searchStore.ts stays inside the 400-line store budget (scripts/check-store-budgets.mjs).

import {
  applyOnlineAwareFiltersAndPage,
  mergeAndDeduplicateSongs,
  type Filters,
  type FilterType,
  type SearchType,
  type SourceTabType,
} from "@/lib/search/onlineSearch";
import type { SegmentedSearchResults } from "@/services/MultiSourceResolver";
import type { Song } from "@/types/song";

export type { SearchType, FilterType, SourceTabType, Filters };

export const MAX_RECENT_SEARCHES = 10;
export const MAX_SEARCH_HISTORY = 20;

export const defaultFilters: Filters = {
  type: "all",
  durationRange: null,
  source: "all",
};

function isTokenMatched(field: string, token: string): boolean {
  if (!field || !token) return false;
  const f = field.toLowerCase();
  const t = token.toLowerCase();
  if (!f.includes(t)) return false;

  if (t.length <= 2 && /^[a-z0-9]+$/i.test(t)) {
    const words = f.split(/[\s\-_/.,()[\]{}（）【】]+/).filter(Boolean);
    return words.some((w) => w === t);
  }
  return true;
}

function includesValue(value: string | undefined, query: string): boolean {
  if (!value) return false;
  const v = value.toLowerCase();
  if (v.includes(query)) return true;
  const tokens = query.split(/\s+/).filter(Boolean);
  return tokens.length > 1 && tokens.every((t) => isTokenMatched(v, t));
}

function scoreSong(song: Song, query: string, searchType: SearchType): number {
  const title = song.title.toLowerCase();
  const artist = song.artist.toLowerCase();
  const album = song.album?.toLowerCase() || "";
  const genre = song.genre?.toLowerCase() || "";
  let score = 0;

  if (searchType === "all" || searchType === "song") {
    if (title === query) score = Math.max(score, 100);
    else if (title.startsWith(query)) score = Math.max(score, 85);
    else if (title.includes(query)) score = Math.max(score, 65);
  }

  if (searchType === "all" || searchType === "artist") {
    if (artist === query || artist.startsWith(query)) score = Math.max(score, 55);
    else if (artist.includes(query)) score = Math.max(score, 45);
  }

  if (searchType === "all" || searchType === "album") {
    if (album.includes(query)) score = Math.max(score, 35);
  }

  if (searchType === "all" && genre.includes(query)) {
    score = Math.max(score, 25);
  }

  const tokens = query.split(/\s+/).filter((t) => t.length > 0);
  if (tokens.length > 1) {
    let matchedCount = 0;
    for (const token of tokens) {
      if (
        isTokenMatched(title, token) ||
        isTokenMatched(artist, token) ||
        isTokenMatched(album, token)
      ) {
        matchedCount++;
      }
    }
    if (matchedCount === tokens.length) {
      score = Math.max(score, 80 + matchedCount * 5);
    }
  }

  return score;
}

export const initialSegmented: SegmentedSearchResults = {
  netease: [],
  qq: [],
  kugou: [],
  kuwo: [],
  qishui: [],
  local: [],
  lx_custom: [],
  all: [],
  providerStatuses: [],
};

export function filterAndPageSongs(
  songs: Song[],
  query: string,
  searchType: SearchType,
  filters: Filters,
  page: number,
  pageSize: number
): { paged: Song[]; total: number } {
  return applyOnlineAwareFiltersAndPage(
    songs,
    query,
    searchType,
    filters,
    page,
    pageSize,
    scoreSong,
    includesValue
  );
}

export function getSongsForSourceTab(
  tab: SourceTabType,
  segmented: SegmentedSearchResults,
  localCorpus: Song[],
  query = "",
  searchType: SearchType = "all"
): Song[] {
  if (tab === "all") {
    if (segmented.all.length === 0) return localCorpus;
    const lowerQuery = query.toLowerCase().trim();
    const matchedLocal = lowerQuery
      ? localCorpus.filter((s) => scoreSong(s, lowerQuery, searchType) > 0)
      : [];
    return mergeAndDeduplicateSongs(matchedLocal, segmented.all);
  }
  if (tab === "netease") return segmented.netease;
  if (tab === "qq") return segmented.qq;
  if (tab === "kugou") return segmented.kugou;
  if (tab === "kuwo") return segmented.kuwo;
  if (tab === "qishui") return segmented.qishui;
  if (tab === "local") return localCorpus.filter((s) => s.source === "local" || !s.source);
  if (tab === "lx_custom") return segmented.lx_custom;
  return segmented.all;
}

export function computeTabPagedResults(
  tab: SourceTabType,
  segmented: SegmentedSearchResults,
  localCorpus: Song[],
  query: string,
  searchType: SearchType,
  filters: Filters,
  page: number,
  pageSize: number
): { paged: Song[]; total: number } {
  const targetSongs = getSongsForSourceTab(tab, segmented, localCorpus, query, searchType);
  return filterAndPageSongs(targetSongs, query, searchType, filters, page, pageSize);
}
