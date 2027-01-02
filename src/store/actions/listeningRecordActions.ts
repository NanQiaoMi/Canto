/**
 * 播放记录的唯一写入口：排行、统计与成就、听歌日志一起写，保证三处对得上。
 * 只由播放流程（useAudioPlayer 的媒体事件）调用，面板只读。
 */
import { deriveJournalMood, getIsoDate, rollupDay } from "@/lib/journal/listeningJournal";
import {
  createListeningSession,
  type ListeningPlay,
  type ListeningTick,
} from "@/lib/playback/listeningSession";
import {
  addHistoryListenTime,
  recordHistoryPlay,
  recordSeen,
  type UniqueCounts,
} from "@/lib/stats/listeningHistory";
import { getSongEmotion, trimListeningJournal } from "@/store/actions/playbackEngineActions";
import { useListeningJournalStore } from "@/store/listeningJournalStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useStatsAchievementsStore } from "@/store/statsAchievementsStore";
import type { Song } from "@/types/song";

const MIN_PLAY_SECONDS = 5;
const FLUSH_SECONDS = 15;

/** 听歌日志里出现过、曲库里还在的歌，用来补第一次的「听过」名单。 */
function getJournaledSongs(): Song[] {
  const played = new Set(
    Object.values(useListeningJournalStore.getState().eventsByDate)
      .flat()
      .map((event) => event.songId)
  );
  return usePlaylistStore.getState().songs.filter((song) => played.has(song.id));
}

/** 只增不减：从备份恢复后，本机名单可能比原来的数少。 */
function raiseUniqueCounts(counts: UniqueCounts): void {
  useStatsAchievementsStore.setState(({ listeningStats: stats }) => ({
    listeningStats: {
      ...stats,
      uniqueSongs: Math.max(stats.uniqueSongs, counts.uniqueSongs),
      uniqueArtists: Math.max(stats.uniqueArtists, counts.uniqueArtists),
      uniqueAlbums: Math.max(stats.uniqueAlbums, counts.uniqueAlbums),
    },
  }));
}

/** 已计数的那次播放又听了 seconds 秒：只加时长，不加次数。 */
function addStatsListenTime(seconds: number): void {
  useStatsAchievementsStore.setState(({ listeningStats: stats }) => {
    // 最后一天就是这次播放计数的那天，跨零点也归到同一天。
    const lastDay = stats.dailyPlayData.at(-1);
    return {
      listeningStats: {
        ...stats,
        totalListenTime: stats.totalListenTime + seconds,
        dailyPlayData: lastDay
          ? [
              ...stats.dailyPlayData.slice(0, -1),
              { ...lastDay, listenTime: lastDay.listenTime + seconds },
            ]
          : stats.dailyPlayData,
      },
    };
  });
  // 只看时长类：时段类成就每检查一次就加 1，跟着时长一起查会虚增。
  const { checkAchievements, listeningStats } = useStatsAchievementsStore.getState();
  checkAchievements(listeningStats, "time");
}

function addJournalListenTime(songId: string, playedAt: number, seconds: number): void {
  useListeningJournalStore.setState((state) => {
    const date = getIsoDate(0, new Date(playedAt));
    const events = (state.eventsByDate[date] || []).map((event) =>
      event.songId === songId && event.playedAt === playedAt
        ? { ...event, listenSeconds: event.listenSeconds + seconds }
        : event
    );
    if (events.length === 0) return state;
    return {
      eventsByDate: { ...state.eventsByDate, [date]: events },
      days: { ...state.days, [date]: rollupDay(date, events, state.days[date]?.note) },
    };
  });
}

function recordPlay({ song, startedAt }: ListeningPlay<Song>, seconds: number): void {
  if (!song.id) return;

  raiseUniqueCounts(recordSeen(song, getJournaledSongs));
  recordHistoryPlay(song, seconds);
  useStatsAchievementsStore
    .getState()
    .recordPlay(song, seconds, false, false, song.format || "standard");
  useListeningJournalStore.getState().recordPlay({
    songId: song.id,
    playedAt: startedAt,
    listenSeconds: seconds,
    mood: deriveJournalMood(getSongEmotion(song.id)),
  });
  trimListeningJournal();
}

function addListenTime({ song, startedAt }: ListeningPlay<Song>, seconds: number): void {
  if (!song.id) return;
  addHistoryListenTime(song.id, seconds);
  addStatsListenTime(seconds);
  addJournalListenTime(song.id, startedAt, seconds);
}

const session = createListeningSession<Song>({
  minSeconds: MIN_PLAY_SECONDS,
  flushSeconds: FLUSH_SECONDS,
  onPlay: recordPlay,
  onListen: addListenTime,
});

export const trackListening = (tick: ListeningTick<Song>): void => session.tick(tick);
/** 暂停 / 缓冲：写掉已听的时长，恢复后继续同一次播放。 */
export const suspendListening = (): void => session.suspend();
/** 页面切到后台或关闭前写掉攒着的时长。 */
export const flushListening = (): void => session.flush();
/** 切歌 / 放完：这次播放结束。 */
export const finishListening = (): void => session.finish();
