import { probeAudio } from "@/lib/audio/probeAudio";
import { readDuration } from "@/lib/audio/readDuration";
import { isLocalSong } from "@/lib/search/onlineSearch";
import type { Song } from "@/types/song";
import { multiSourceResolver } from "./MultiSourceResolver";

/** 一首歌最多等这么久；再慢，点了也等不及 */
const CHECK_MS = 10_000;
const REMEMBER_MS = 15 * 60_000;

/** 差得多，说明拿到的是别的版本或被截短了。歌本身没写时长时，读得出长度就行。 */
export const isSameLength = (actual: number, expected: number): boolean =>
  actual > 0 && (!expected || Math.abs(actual - expected) <= Math.max(15, expected * 0.1));

const checked = new Map<string, { ok: boolean; at: number }>();

export const forgetPlayability = () => checked.clear();

/** 真的去取一次播放链接并读一点内容。取到的链接解析器会记着，点播放时不用再等。 */
export async function canPlay(song: Song, signal?: AbortSignal): Promise<boolean> {
  if (isLocalSong(song) || /^(blob|offline|data):/.test(song.audioUrl ?? "")) return true;
  const key = `${song.source}:${song.id}`;
  const known = checked.get(key);
  if (known && Date.now() - known.at < REMEMBER_MS) return known.ok;

  const timeout = AbortSignal.timeout(CHECK_MS);
  const limited = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const { id, title, artist, album, duration, source } = song;
  const link = await multiSourceResolver.resolvePlayableAudio(
    { id, title, artist, album, duration, source },
    { signal: limited }
  );
  const ok =
    link !== null &&
    Boolean(link.url) &&
    !link.isTrial &&
    (await probeAudio(link.url, duration, limited)) === null &&
    isSameLength(await readDuration(link.url, limited), duration);
  if (!signal?.aborted) checked.set(key, { ok, at: Date.now() });
  return ok;
}
