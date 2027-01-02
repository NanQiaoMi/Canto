import type { Song } from "@/types/song";
import type { ListeningRecord } from "./listeningHistory";

const DAY_MS = 24 * 60 * 60_000;
/** 一个月没放，就算很久 */
const AWAY_MS = 30 * DAY_MS;

export function agoText(ms: number): string {
  const days = Math.floor(ms / DAY_MS);
  if (days < 60) return `${days} 天`;
  if (days < 365) return `${Math.floor(days / 30)} 个月`;
  return `${Math.floor(days / 365)} 年`;
}

export interface LongUnheard {
  song: Song;
  /** 多久没放了，例如「3 个月」 */
  ago: string;
}

/** 曲库里放过、但至少一个月没再放的歌。以前放得多的在前，一样多的先看隔得久的 */
export function longUnheard(
  library: readonly Song[],
  records: Readonly<Record<string, Pick<ListeningRecord, "playCount" | "lastPlayedAt">>>,
  now: number,
  limit: number
): LongUnheard[] {
  return library
    .flatMap((song) => {
      const record = records[song.id];
      return record && now - record.lastPlayedAt >= AWAY_MS ? [{ song, record }] : [];
    })
    .sort(
      (a, b) =>
        b.record.playCount - a.record.playCount || a.record.lastPlayedAt - b.record.lastPlayedAt
    )
    .slice(0, limit)
    .map(({ song, record }) => ({ song, ago: agoText(now - record.lastPlayedAt) }));
}
