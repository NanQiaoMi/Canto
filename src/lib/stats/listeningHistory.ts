/**
 * 听歌排行的数据（localStorage `listening_history` / `artist_stats`）与
 * 「听过哪些歌、歌手、专辑」的名单（`listening_seen_v1`，成就按它数）。
 *
 * 写入只由播放流程发起（store/actions/listeningRecordActions），面板只读。
 */
import type { Song } from "@/types/song";
import { writeWithPolicy } from "@/lib/storage/quotaPolicy";

export interface ListeningRecord {
  songId: string;
  song: Song;
  playCount: number;
  /** 毫秒 */
  totalListenTime: number;
  lastPlayedAt: number;
  weekPlayCount: number;
  monthPlayCount: number;
  lastWeekPlayedAt: number;
  lastMonthPlayedAt: number;
}

export type ListeningHistoryMap = Record<string, ListeningRecord>;

interface StoredArtistStats {
  playCount: number;
  totalListenTime: number;
  songs: string[];
}

interface SeenLists {
  songs: string[];
  artists: string[];
  albums: string[];
}

export interface UniqueCounts {
  uniqueSongs: number;
  uniqueArtists: number;
  uniqueAlbums: number;
}

const HISTORY_KEY = "listening_history";
const ARTIST_STATS_KEY = "artist_stats";
const SEEN_KEY = "listening_seen_v1";
const MAX_HISTORY_ITEMS = 150; // Reduced from 500 to prevent QuotaExceededError
const EMERGENCY_HISTORY_ITEMS = 50;
const MAX_ARTIST_STATS = 50; // Reduced from 100

/** 没有标签的歌会带占位名，不能算成一位歌手或一张专辑。 */
const PLACEHOLDER_NAME = /^(未知(专辑|歌手|艺术家|艺人)|unknown( (artist|album))?)$/i;

export const isKnownName = (name: string | undefined): name is string =>
  Boolean(name) && !PLACEHOLDER_NAME.test(name!);

/** 本周从周一零点算起。 */
export function startOfWeek(now: number): number {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return date.getTime();
}

export function startOfMonth(now: number): number {
  const date = new Date(now);
  return new Date(date.getFullYear(), date.getMonth(), 1).getTime();
}

function readJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const data = localStorage.getItem(key);
    return data ? (JSON.parse(data) as T) : null;
  } catch (error) {
    console.error(`Failed to load ${key}:`, error);
    return null;
  }
}

/** 逐个尝试更小的版本；都写不下就保留旧数据，不清空。 */
function writeJson(key: string, candidates: unknown[]): void {
  const outcome = writeWithPolicy(
    candidates.map((value) => ({ value: JSON.stringify(value) })),
    (value) => localStorage.setItem(key, value)
  );
  if (!outcome.ok) console.warn(`Failed to save ${key}, keeping previous data:`, outcome.reason);
}

export function readListeningHistory(): ListeningHistoryMap {
  return readJson<ListeningHistoryMap>(HISTORY_KEY) ?? {};
}

/** 每位歌手一共放了几次（最多记 50 位） */
export function readArtistPlays(): { artist: string; playCount: number }[] {
  const stats = readJson<Record<string, StoredArtistStats>>(ARTIST_STATS_KEY) ?? {};
  return Object.entries(stats).map(([artist, { playCount }]) => ({ artist, playCount }));
}

let cachedRaw: string | null = null;
let cachedHistory: ListeningHistoryMap = {};

/** 只读场景用：内容没变就不重复解析（快速混音会对整个曲库逐首查询）。不要修改返回值。 */
export function peekListeningHistory(): Readonly<ListeningHistoryMap> {
  if (typeof window === "undefined") return {};
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(HISTORY_KEY);
  } catch {
    return {};
  }
  if (raw !== cachedRaw) {
    cachedHistory = readListeningHistory();
    cachedRaw = raw;
  }
  return cachedHistory;
}

function mostRecent(history: ListeningHistoryMap, limit: number): ListeningHistoryMap {
  const entries = Object.entries(history);
  if (entries.length <= limit) return history;
  return Object.fromEntries(
    entries.sort(([, a], [, b]) => b.lastPlayedAt - a.lastPlayedAt).slice(0, limit)
  );
}

/** 听过的歌的名单，比排行留得久 */
export const readHeardSongIds = (): Set<string> =>
  new Set(readJson<SeenLists>(SEEN_KEY)?.songs ?? []);

export function saveListeningHistory(history: ListeningHistoryMap): void {
  if (typeof window === "undefined") return;
  writeJson(HISTORY_KEY, [
    mostRecent(history, MAX_HISTORY_ITEMS),
    mostRecent(history, EMERGENCY_HISTORY_ITEMS),
  ]);
}

function toStoredSong(song: Song): Song {
  return {
    id: song.id,
    title: song.title,
    artist: song.artist,
    album: song.album,
    duration: song.duration,
    cover: song.cover?.startsWith("data:image/") ? "" : song.cover,
    source: song.source,
  };
}

/** 记一次播放。seconds 是计数那一刻已经听了多久。 */
export function recordHistoryPlay(song: Song, seconds: number, now = Date.now()): void {
  const history = readListeningHistory();
  const record = history[song.id];
  if (record) {
    // 跨周 / 跨月后从 1 重新数，否则「本周」会一直等于总次数。
    const sameWeek = record.lastPlayedAt >= startOfWeek(now);
    const sameMonth = record.lastPlayedAt >= startOfMonth(now);
    record.playCount += 1;
    record.weekPlayCount = sameWeek ? record.weekPlayCount + 1 : 1;
    record.monthPlayCount = sameMonth ? record.monthPlayCount + 1 : 1;
    record.totalListenTime += seconds * 1000;
    record.lastPlayedAt = now;
  } else {
    history[song.id] = {
      songId: song.id,
      song: toStoredSong(song),
      playCount: 1,
      totalListenTime: seconds * 1000,
      lastPlayedAt: now,
      weekPlayCount: 1,
      monthPlayCount: 1,
      lastWeekPlayedAt: now,
      lastMonthPlayedAt: now,
    };
  }
  saveListeningHistory(history);
  recordArtistPlay(song);
}

export function addHistoryListenTime(songId: string, seconds: number): void {
  const history = readListeningHistory();
  if (!history[songId]) return;
  history[songId].totalListenTime += seconds * 1000;
  saveListeningHistory(history);
}

function recordArtistPlay(song: Song): void {
  const stats = readJson<Record<string, StoredArtistStats>>(ARTIST_STATS_KEY) ?? {};
  const artist = song.artist || "Unknown Artist";
  const entry = (stats[artist] ??= { playCount: 0, totalListenTime: 0, songs: [] });
  entry.playCount += 1;
  if (!entry.songs.includes(song.id)) entry.songs.push(song.id);
  const kept = Object.entries(stats)
    .sort(([, a], [, b]) => b.playCount - a.playCount)
    .slice(0, MAX_ARTIST_STATS);
  writeJson(ARTIST_STATS_KEY, [Object.fromEntries(kept)]);
}

/**
 * 把这首歌记进「听过」名单，返回去重后的数量。
 * 排行只留 150 首、歌手只留 50 位，数不出更大的成就，所以名单单独存。
 * 第一次没有名单时，用已有的排行记录和 getEarlierSongs 补上以前听过的。
 */
export function recordSeen(song: Song, getEarlierSongs: () => Song[]): UniqueCounts {
  const stored = readJson<SeenLists>(SEEN_KEY);
  const songs = new Set(stored?.songs);
  const artists = new Set(stored?.artists);
  const albums = new Set(stored?.albums);
  const before = songs.size + artists.size + albums.size;
  const add = (item: Song) => {
    if (item.id) songs.add(item.id);
    if (isKnownName(item.artist)) artists.add(item.artist);
    if (isKnownName(item.album)) albums.add(item.album);
  };

  if (!stored) {
    Object.values(readListeningHistory()).forEach((record) => add(record.song));
    getEarlierSongs().forEach(add);
  }
  add(song);

  if (songs.size + artists.size + albums.size !== before) {
    writeJson(SEEN_KEY, [{ songs: [...songs], artists: [...artists], albums: [...albums] }]);
  }
  return { uniqueSongs: songs.size, uniqueArtists: artists.size, uniqueAlbums: albums.size };
}
