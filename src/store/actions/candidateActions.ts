/** 收集推荐和混音的候选歌。读的都是「此刻」的曲库、记录和账号，所以放在动作层。 */
import { readSavedPlaylists } from "@/lib/library/savedPlaylists";
import { isDetectedBPM } from "@/lib/audio/bpmInfo";
import { estimateEnergy } from "@/lib/emotion/localEmotionEstimator";
import type { SongFeel } from "@/lib/mix/flowOrder";
import type { SongLevel } from "@/lib/mix/mixShape";
import { rankForMix, type SmartMixKnobs } from "@/lib/mix/sessionBuilder";
import {
  arrangeDaily,
  mergeCandidates,
  sampleEvenly,
  type Candidate,
} from "@/lib/recommendation/candidates";
import { fetchOnlineSupplementCandidates } from "@/lib/recommendation/onlineSupplement";
import { formatLocalDateKey } from "@/lib/recommendation/freshness";
import {
  peekListeningHistory,
  readArtistPlays,
  readHeardSongIds,
} from "@/lib/stats/listeningHistory";
import { specificReasons, type ReasonFacts } from "@/lib/recommendation/specificReason";
import type { Song } from "@/types/song";
import {
  scoreSongForRecommendation,
  type DailyRecommendationMode,
  type RecommendationContext,
} from "@/utils/recommendationLogic";
import { useCrossfadeStore } from "../crossfadeStore";
import { useEmotionStore } from "../emotionStore";
import { usePlaylistStore } from "../playlistStore";
import { useQueueStore } from "../queueStore";
import { useStatsAchievementsStore } from "../statsAchievementsStore";
import { useUserAccountStore } from "../userAccountStore";
import {
  getFavoriteSongs,
  getNegativeFeedback,
  refreshRecommendations,
} from "./recommendationActions";

const PER_PLAYLIST = 150;

export interface CandidatePool {
  candidates: Candidate[];
  /** 哪些来源没取到，直接给人看 */
  problems: string[];
}

interface ChartsReply {
  charts?: { name: string; songs: Song[] }[];
  failed?: string[];
}

async function readJson<T>(url: string, signal?: AbortSignal, headers?: HeadersInit): Promise<T> {
  const timeout = AbortSignal.timeout(12_000);
  const response = await fetch(url, {
    headers,
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function readOnline(library: Song[], signal?: AbortSignal) {
  const { neteaseUser, neteaseCookie } = useUserAccountStore.getState();
  const headers = { "x-netease-cookie": neteaseCookie };
  const listening = useStatsAchievementsStore.getState().listeningStats;
  const [daily, charts, artists] = await Promise.allSettled([
    neteaseUser.loggedIn
      ? readJson<{ songs: Song[] }>("/api/user/daily", signal, headers)
      : Promise.resolve({ songs: [] }),
    readJson<ChartsReply>("/api/charts", signal),
    fetchOnlineSupplementCandidates({
      localSongs: library,
      topArtists: (listening.topArtists ?? []).slice(0, 3).map(({ artist }) => artist),
      enabled: true,
      targetCandidateCount: library.length + 20,
      signal,
    }),
  ]);
  const problems: string[] = [];
  const account: Candidate[] = [];
  const chart: Candidate[] = [];
  if (daily.status === "fulfilled") {
    for (const song of daily.value.songs) {
      account.push({ song, kind: "account", reason: "网易云给你的每日推荐" });
    }
  } else problems.push("网易云的每日推荐");
  if (artists.status === "fulfilled") {
    for (const { song, reasonLabel } of artists.value) {
      chart.push({ song, kind: "chart", reason: reasonLabel });
    }
  }
  if (charts.status === "fulfilled") {
    problems.push(...(charts.value.failed ?? []));
    for (const { name, songs } of charts.value.charts ?? []) {
      songs.forEach((song, index) =>
        chart.push({ song, kind: "chart", reason: `${name}第 ${index + 1} 名` })
      );
    }
  } else problems.push("各平台的榜单");
  return { account, chart, problems };
}

export async function collectCandidates(options: {
  online: boolean;
  signal?: AbortSignal;
}): Promise<CandidatePool> {
  const library = usePlaylistStore.getState().songs;
  const blocked = getNegativeFeedback();
  const online = options.online
    ? await readOnline(library, options.signal)
    : { account: [], chart: [], problems: [] };
  const candidates = mergeCandidates(
    [
      library.map((song) => ({ song, kind: "library", reason: "" })),
      online.account,
      getFavoriteSongs().map((song) => ({ song, kind: "favorite", reason: "" })),
      Object.values(peekListeningHistory())
        .filter(({ playCount }) => playCount >= 2)
        .map(({ song }) => ({ song, kind: "history", reason: "" })),
      ...readSavedPlaylists().map(({ title, songs }) =>
        sampleEvenly(songs ?? [], PER_PLAYLIST).map(
          (song): Candidate => ({ song, kind: "playlist", reason: `在你的歌单「${title}」里` })
        )
      ),
      online.chart,
    ] as Candidate[][],
    {
      songIds: new Set(blocked.map(({ songId }) => songId)),
      artists: new Set(
        blocked.flatMap(({ artist }) => (artist ? [artist.toLowerCase().trim()] : []))
      ),
    }
  );
  return { candidates, problems: online.problems };
}

function buildContext(mode: DailyRecommendationMode): RecommendationContext {
  const { listeningStats } = useStatsAchievementsStore.getState();
  return {
    recentSongs: useQueueStore
      .getState()
      .history.slice(0, 20)
      .map((song) => ({ ...song, source: "local" })),
    topArtists: (listeningStats.topArtists ?? []).slice(0, 5).map(({ artist }) => artist),
    topGenres: (listeningStats.genreDistribution ?? []).slice(0, 5).map(({ genre }) => genre),
    skippedSongIds: new Set(),
    favoriteSongIds: new Set(getFavoriteSongs().map(({ id }) => id)),
    mode,
  };
}

/** 排好先后的每日推荐候选，还没试能不能放 */
export async function rankDaily(options: {
  mode: DailyRecommendationMode;
  batch: number;
  exclude: ReadonlySet<string>;
  online: boolean;
  signal?: AbortSignal;
}): Promise<CandidatePool> {
  const { candidates, problems } = await collectCandidates(options);
  const context = buildContext(options.mode);
  const { topSongs } = useStatsAchievementsStore.getState().listeningStats;
  const playCounts = new Map((topSongs ?? []).map((item) => [item.song.id, item.playCount]));
  const scoreOf = (song: Song) =>
    scoreSongForRecommendation({ ...song, playCount: playCounts.get(song.id) ?? 0 }, context).score;
  refreshRecommendations(
    candidates.filter(({ kind }) => kind === "library").map(({ song }) => song),
    context
  );
  const seed = `${formatLocalDateKey()}:${options.mode.name}:${options.batch}`;
  const ordered = arrangeDaily(candidates, scoreOf, seed);
  // 刚看过的排到最后：歌不够时还能再出现，够的话不重复
  return {
    candidates: [
      ...ordered.filter(({ song }) => !options.exclude.has(song.id)),
      ...ordered.filter(({ song }) => options.exclude.has(song.id)),
    ],
    problems,
  };
}

/** 逐首说清楚为什么推，最说明问题的在前。origins 是从哪里找来的 */
export function explainSongs(
  songs: readonly Song[],
  origins: Readonly<Record<string, string>>
): Map<string, string[]> {
  const facts: ReasonFacts = {
    records: peekListeningHistory(),
    artistPlays: new Map(readArtistPlays().map((item) => [item.artist, item.playCount])),
    heardIds: readHeardSongIds(),
    favoriteIds: new Set(getFavoriteSongs().map(({ id }) => id)),
    now: Date.now(),
  };
  const library = new Map(usePlaylistStore.getState().songs.map((song) => [song.id, song]));
  // 存下来的推荐不带加进曲库的时间，借曲库里那一份
  return new Map(
    songs.map((song) => [
      song.id,
      specificReasons(library.get(song.id) ?? song, facts, origins[song.id]),
    ])
  );
}

/** 量过的速度，和 AI 或手动标过的情绪；按歌名猜的（local）不算 */
export function getSongFeel(song: Song): SongFeel {
  const info = useCrossfadeStore.getState().getBPMInfo(song.id);
  const mood = useEmotionStore.getState().emotionMap[song.id];
  return {
    bpm: (isDetectedBPM(info) ? info.bpm : undefined) || song.bpm || undefined,
    mood: mood && mood.source !== "local" ? { x: mood.x, y: mood.y } : undefined,
  };
}

/** 这首歌多带劲：标过的情绪最准，其次是量过的节奏，再就是按曲风和歌词估 */
export function getSongLevel(song: Song): SongLevel {
  const { bpm, mood } = getSongFeel(song);
  if (mood) return { kind: "known", level: (mood.y + 1) / 2 };
  if (bpm) return { kind: "known", level: Math.max(0, Math.min(1, (bpm - 60) / 110)) };
  const level = estimateEnergy(song);
  return { kind: level === null ? "none" : "guess", level };
}

/** 最近放过的歌，最近的在前 */
export const getRecentSongIds = (): string[] =>
  useQueueStore
    .getState()
    .history.slice(0, 20)
    .map(({ id }) => id);

export interface MixPool extends CandidatePool {
  /** 每首歌为什么在这一组里 */
  reasons: Record<string, string>;
}

/** 从第一首出发排好先后的候选。同一位歌手最多占四分之一，剩下的排到最后备用。 */
export async function rankMix(options: {
  seed: Song;
  knobs: SmartMixKnobs;
  exclude: ReadonlySet<string>;
  online: boolean;
  signal?: AbortSignal;
}): Promise<MixPool> {
  const { seed, knobs, exclude, online, signal } = options;
  const [pool, related] = await Promise.all([
    collectCandidates({ online, signal }),
    online
      ? fetchOnlineSupplementCandidates({
          localSongs: [seed],
          enabled: true,
          targetCandidateCount: 21,
          signal,
        }).catch(() => [])
      : [],
  ]);
  const candidates = mergeCandidates([
    [{ song: seed, kind: "library", reason: "" }],
    related.map(({ song, reasonLabel }) => ({ song, kind: "chart", reason: reasonLabel })),
    pool.candidates,
  ]).filter(({ song }) => song.id !== seed.id);
  const byId = new Map(candidates.map((item) => [item.song.id, item]));

  const ranked = rankForMix({
    seedSong: seed,
    library: candidates.map(({ song }) => song),
    recentSongIds: getRecentSongIds(),
    knobs,
  }).flatMap((song) => byId.get(song.id) ?? []);

  const perArtist = Math.max(1, Math.floor(knobs.length / 4));
  const counts = new Map<string, number>([[seed.artist, 1]]);
  const first: Candidate[] = [];
  const later: Candidate[] = [];
  for (const item of ranked) {
    const { artist, id } = item.song;
    const count = counts.get(artist) ?? 0;
    if (exclude.has(id) || count >= perArtist) later.push(item);
    else {
      first.push(item);
      counts.set(artist, count + 1);
    }
  }
  const explain = ({ song, reason }: Candidate): string => {
    if (song.artist === seed.artist) return "和第一首同一位歌手";
    if (song.genre && song.genre === seed.genre) return `和第一首同样是${song.genre}`;
    return reason;
  };
  const facts = explainSongs(
    candidates.map(({ song }) => song),
    Object.fromEntries(candidates.map((item) => [item.song.id, explain(item)]))
  );
  return {
    candidates: [...first, ...later],
    problems: pool.problems,
    reasons: Object.fromEntries([...facts].map(([id, reasons]) => [id, reasons[0] ?? ""])),
  };
}
