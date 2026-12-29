import { isKnownName, type ListeningHistoryMap } from "@/lib/stats/listeningHistory";
import { timeText } from "@/lib/stats/report";
import type { Song } from "@/types/song";
import { formatTime } from "@/utils/formatTime";
import { singersOf } from "./shelfSections";

/** 再多就细得点不准，不分圈 */
const MAX_RINGS = 24;
/** 唱片画在 100×100 里：最外一圈的外沿，和片心纸的边 */
const RIM = 49.5;
export const LABEL_RADIUS = 17;

export interface Ring {
  song: Song;
  outer: number;
  inner: number;
}

/** 不知道多长的歌，按其他歌的平均长度算 */
function lengthsOf(songs: Song[]): number[] {
  const known = songs.map(({ duration }) => duration).filter((seconds) => seconds > 0);
  const usual = known.length ? known.reduce((sum, seconds) => sum + seconds, 0) / known.length : 1;
  return songs.map(({ duration }) => (duration > 0 ? duration : usual));
}

/** 唱片按歌分圈：从外往里一首接一首，圈宽就是歌长 */
export function ringsOf(songs: Song[]): Ring[] {
  if (songs.length < 2 || songs.length > MAX_RINGS) return [];
  const lengths = lengthsOf(songs);
  const total = lengths.reduce((sum, seconds) => sum + seconds, 0);
  let passed = 0;
  const at = () => RIM - ((RIM - LABEL_RADIUS) * passed) / total;
  return songs.map((song, index) => {
    const outer = at();
    passed += lengths[index];
    return { song, outer, inner: at() };
  });
}

/** 离圆心这么远（100×100 里的单位）是哪一圈；不在圈上是 -1 */
export const ringAt = (rings: Ring[], distance: number): number =>
  rings.findIndex(({ outer, inner }) => distance <= outer && distance > inner);

/** 整张放到了几分之几 */
export function recordProgress(songs: Song[], currentId: string, seconds: number): number {
  const index = songs.findIndex(({ id }) => id === currentId);
  if (index < 0) return 0;
  const lengths = lengthsOf(songs);
  const sum = (list: number[]) => list.reduce((all, item) => all + item, 0);
  const passed = sum(lengths.slice(0, index)) + Math.min(seconds, lengths[index]);
  return passed / sum(lengths);
}

export interface Fact {
  big: string;
  small: string;
}

/** 封套背面印的几行：只写知道的，没有播放记录就不提 */
export function backFacts(songs: Song[], history: Readonly<ListeningHistoryMap>): Fact[] {
  const facts: Fact[] = [];
  const known = songs.filter(({ duration }) => duration > 0);
  const seconds = known.reduce((sum, { duration }) => sum + duration, 0);
  const isSingle = songs.length === 1;
  if (known.length > 0) {
    const unknown = songs.length - known.length;
    facts.push(
      isSingle
        ? { big: formatTime(seconds), small: "这首歌多长" }
        : {
            big: timeText(seconds),
            small: unknown > 0 ? `从头放到尾，${unknown} 首不知道多长，没算` : "从头放到尾",
          }
    );
  }
  if (isSingle) {
    const [{ album }] = songs;
    if (isKnownName(album)) facts.push({ big: album, small: "专辑" });
  } else {
    const singers = new Set(
      songs.flatMap(({ artist }) => singersOf(artist ?? "").map((name) => name.toLowerCase()))
    );
    if (singers.size > 0) facts.push({ big: `${singers.size} 位`, small: "歌手" });
  }
  const played = [...new Set(songs.map(({ id }) => id))].flatMap((id) => history[id] ?? []);
  const plays = played.reduce((sum, { playCount }) => sum + playCount, 0);
  if (plays > 0) {
    const most = played.reduce((a, b) => (b.playCount > a.playCount ? b : a));
    facts.push({
      big: `${plays} 次`,
      small: isSingle ? "记录里放过" : `记录里放过，最常放《${most.song.title}》`,
    });
  }
  return facts;
}
