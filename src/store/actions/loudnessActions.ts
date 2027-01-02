/**
 * 「每首歌差不多响」：换歌的那一刻就把这首的音量摆好，放着的时候不再变。
 * 只有本机的歌能量出来；没量过的网上的歌不动。
 */
import { AudioEngine } from "@/lib/audio/AudioEngine";
import { levelFor } from "@/lib/audio/loudness";
import { loudnessOfSong, typicalLoudness } from "@/lib/audio/loudnessBook";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";

/** 哪个播放器里装着哪首歌 */
const loaded = new Map<HTMLAudioElement, string>();
/** 听过却量不出来的（浏览器解不开的格式）：不动 */
const unheard = new Set<string>();

function levelOf(songId: string): number {
  if (!useAudioStore.getState().loudnessNormalization) return 1;
  const known = loudnessOfSong(songId);
  if (known !== null) return levelFor(known);
  // 本机的歌头一回放，还没量好：先按平常那么响估一个，量好再慢慢挪过去，不至于一下子很响
  const { currentSong } = usePlayerStore.getState();
  const isStored =
    currentSong?.source === "local" && currentSong.id === songId && !unheard.has(songId);
  return isStored ? levelFor(typicalLoudness()) : 1;
}

/** 换歌：新的一首还没出声，直接摆好 */
export function levelDeck(audio: HTMLAudioElement, songId: string | null): void {
  if (songId === null) return;
  loaded.set(audio, songId);
  AudioEngine.getInstance().setLevel(audio, levelOf(songId));
}

/** 正放着的时候变了（开关、刚量好）：慢慢挪过去 */
export function glideLevels(seconds: number): void {
  for (const [audio, songId] of loaded)
    AudioEngine.getInstance().setLevel(audio, levelOf(songId), seconds);
}

/** 这首量不出来：从估的那个音量回到原样 */
export function giveUpOn(songId: string, seconds: number): void {
  unheard.add(songId);
  glideLevels(seconds);
}
