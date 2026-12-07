import type { Song } from "@/types/song";
import type { MusicSourceId } from "@/types/sourceConfig";

export type SearchType = "all" | "song" | "artist" | "album";

export type FilterType = "all" | "title" | "artist" | "album";

export type SourceTabType = "all" | MusicSourceId;

export interface Filters {
  type: FilterType;
  durationRange: { min: number; max: number } | null;
  source: string;
}

export type SearchProviderStatusState = "ok" | "timeout" | "failed" | "unconfigured";

export interface SearchProviderStatus {
  source: MusicSourceId;
  label: string;
  state: SearchProviderStatusState;
  count: number;
  error?: string;
}

export interface SearchProviderError extends Error {
  providerStatuses?: SearchProviderStatus[];
}

export const SEARCH_PROVIDER_LABELS: Record<string, string> = {
  netease: "网易云",
  qq: "QQ 音乐",
  kugou: "酷狗",
  kuwo: "酷我",
  qishui: "汽水",
  lx_custom: "洛雪源",
  local: "本地",
};

export function isLocalSong(song: Pick<Song, "source">): boolean {
  return !song.source || song.source === "local" || song.source === "upload";
}

function normalizePart(text: string | undefined): string {
  return (text || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s*([()（）[\]【】\-·•/])\s*/g, "$1");
}

export function normalizeTrackKey(title: string, artist: string): string {
  return `${normalizePart(title)}::${normalizePart(artist)}`;
}

/**
 * 合并本地与在线搜索结果：
 * - 按规范化「歌名 + 歌手」去重（不带 source）；
 * - 本地曲目优先作为主条目，同曲目在线版本挂进 `alternateSources`；
 * - 每个在线音源按原始相关度顺序最多保留 `maxOnlinePerSource` 条。
 */
export function mergeAndDeduplicateSongs(
  localSongs: Song[],
  onlineSongs: Song[],
  maxOnlinePerSource = 50
): Song[] {
  const byKey = new Map<string, Song>();
  const ordered: Song[] = [];
  const perSourceCount = new Map<string, number>();

  const attachAlternate = (target: Song, candidate: Song) => {
    if (target.source === candidate.source && target.id === candidate.id) return;
    const alts = target.alternateSources ? [...target.alternateSources] : [];
    const exists = alts.some(
      (a) =>
        a.source === candidate.source &&
        a.id === candidate.id &&
        (a.audioUrl || "") === (candidate.audioUrl || "")
    );
    if (!exists) {
      alts.push({ ...candidate });
      target.alternateSources = alts;
    }
  };

  for (const song of localSongs) {
    const key = normalizeTrackKey(song.title, song.artist);
    const existing = byKey.get(key);
    if (existing) {
      attachAlternate(existing, song);
    } else {
      const cloned: Song = { ...song };
      byKey.set(key, cloned);
      ordered.push(cloned);
    }
  }

  for (const song of onlineSongs) {
    const src = song.source || "online";
    const count = perSourceCount.get(src) || 0;
    if (count >= maxOnlinePerSource) continue;
    perSourceCount.set(src, count + 1);

    const key = normalizeTrackKey(song.title, song.artist);
    const existing = byKey.get(key);
    if (existing) {
      attachAlternate(existing, song);
    } else {
      const cloned: Song = { ...song };
      byKey.set(key, cloned);
      ordered.push(cloned);
    }
  }

  return ordered;
}

/**
 * 过滤与分页：
 * - 本地歌曲按 `scoreLocalFn` 与文本字段过滤并按分值降序；
 * - 在线歌曲信任各音源自身相关度与返回顺序，不再做本地关键词二次过滤（S1），
 *   仅应用结构化筛选（音源 Tab / 时长区间）。
 */
export function applyOnlineAwareFiltersAndPage(
  songs: Song[],
  query: string,
  searchType: SearchType,
  filters: Filters,
  page: number,
  pageSize: number,
  scoreLocalFn: (song: Song, lowerQuery: string, searchType: SearchType) => number,
  includesValueFn: (value: string | undefined, lowerQuery: string) => boolean
): { paged: Song[]; total: number } {
  const lowerQuery = query.toLowerCase().trim();
  const localMatched: Array<{ song: Song; score: number }> = [];
  const onlineKept: Song[] = [];

  for (const song of songs) {
    if (filters.source !== "all" && song.source !== filters.source) continue;
    if (filters.durationRange) {
      const dur = song.duration;
      if (dur < filters.durationRange.min || dur > filters.durationRange.max) continue;
    }

    if (isLocalSong(song)) {
      const score = scoreLocalFn(song, lowerQuery, searchType);
      if (score <= 0) continue;
      if (filters.type !== "all") {
        const fieldValue =
          filters.type === "title"
            ? song.title
            : filters.type === "artist"
              ? song.artist
              : song.album;
        if (!includesValueFn(fieldValue, lowerQuery)) continue;
      }
      localMatched.push({ song, score });
    } else {
      onlineKept.push(song);
    }
  }

  localMatched.sort((a, b) => b.score - a.score || a.song.title.localeCompare(b.song.title));

  const combined = [...localMatched.map((item) => item.song), ...onlineKept];
  const total = combined.length;
  const start = Math.max(0, (page - 1) * pageSize);
  return {
    paged: combined.slice(start, start + pageSize),
    total,
  };
}

let activeSearchController: AbortController | null = null;

export function beginOnlineSearchRequest(): AbortController {
  if (activeSearchController) {
    activeSearchController.abort();
  }
  const controller = new AbortController();
  activeSearchController = controller;
  return controller;
}

export function abortOnlineSearchRequest(): void {
  if (activeSearchController) {
    activeSearchController.abort();
    activeSearchController = null;
  }
}

export function isCurrentOnlineSearch(controller: AbortController): boolean {
  return activeSearchController === controller && !controller.signal.aborted;
}

export function extractProviderStatusesFromError(err: unknown): SearchProviderStatus[] {
  const candidate = err as SearchProviderError | undefined;
  return Array.isArray(candidate?.providerStatuses) ? candidate.providerStatuses : [];
}
