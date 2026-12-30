/** 为什么推这首：只说从记录里查得到的事。查不到就没有理由，不用套话凑 */
import type { ListeningRecord } from "@/lib/stats/listeningHistory";
import type { Song } from "@/types/song";

const DAY_MS = 24 * 60 * 60_000;

export interface ReasonFacts {
  /** 每首歌的播放记录 */
  records: Readonly<Record<string, Pick<ListeningRecord, "playCount" | "lastPlayedAt">>>;
  /** 歌手 → 一共放过几次 */
  artistPlays: ReadonlyMap<string, number>;
  /** 听过的歌的名单，比播放记录留得久 */
  heardIds: ReadonlySet<string>;
  favoriteIds: ReadonlySet<string>;
  now: number;
}

function agoText(ms: number): string {
  const days = Math.floor(ms / DAY_MS);
  if (days < 60) return `${days} 天`;
  if (days < 365) return `${Math.floor(days / 30)} 个月`;
  return `${Math.floor(days / 365)} 年`;
}

/** 几位歌手合唱的，取放得最多的那位 */
function artistReason(artist: string, plays: ReadonlyMap<string, number>): string {
  const names = [artist, ...artist.split(/[;、,/&]/)].map((name) => name.trim()).filter(Boolean);
  const best = names
    .map((name) => ({ name, count: plays.get(name) ?? 0 }))
    .sort((a, b) => b.count - a.count)[0];
  if (!best || best.count < 3) return "";
  const name = best.name.replace(/\s*;\s*/g, "、");
  // 外文名和汉字之间空一格
  const spaceBy = (char?: string) => (/[!-~\u00c0-\u024f]/.test(char ?? "") ? " " : "");
  return `你放过 ${best.count} 次${spaceBy(name[0])}${name}${spaceBy(name.at(-1))}的歌`;
}

/** 最说明问题的排在最前面。origin 是这首歌从哪里找来的（榜单、歌单） */
export function specificReasons(song: Song, facts: ReasonFacts, origin = ""): string[] {
  const record = facts.records[song.id];
  const reasons: string[] = [];
  if (record) {
    const away = facts.now - record.lastPlayedAt;
    const isAway = away >= 30 * DAY_MS;
    const isOften = record.playCount >= 2;
    if (isAway) {
      const often = isOften ? `你放过 ${record.playCount} 次，` : "";
      reasons.push(`${often}${agoText(away)}没听了`);
    } else if (isOften) reasons.push(`你放过 ${record.playCount} 次`);
  }
  if (origin) reasons.push(origin);
  if (facts.favoriteIds.has(song.id)) reasons.push("你喜欢过这首");
  const artist = artistReason(song.artist || "", facts.artistPlays);
  if (artist) reasons.push(artist);
  if (!record && !facts.heardIds.has(song.id) && song.addedAt) {
    const days = Math.floor((facts.now - song.addedAt) / DAY_MS);
    reasons.push(
      days < 1
        ? "今天加进曲库，还没放过"
        : `加进曲库 ${agoText(facts.now - song.addedAt)}，还没放过`
    );
  }
  return [...new Set(reasons)];
}
