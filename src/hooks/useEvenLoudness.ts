import { useEffect } from "react";
import { latestLoudness, loudnessOfSong } from "@/lib/audio/loudnessBook";
import { listenForDisc } from "@/services/discEngraver";
import { giveUpOn, glideLevels } from "@/store/actions/loudnessActions";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";

/** 和唱片刻线一样，先让起播站稳再去听 */
const LISTEN_AFTER_MS = 1200;
const SWITCH_SECONDS = 0.6;
const SETTLE_SECONDS = 3;

/** 打开「每首歌差不多响」以后：正在放的没量过就去量，量好了慢慢挪到合适的音量 */
export function useEvenLoudness(): void {
  const isOn = useAudioStore((state) => state.loudnessNormalization);
  const songId = usePlayerStore((state) => state.currentSong?.id);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const latest = latestLoudness.use();

  useEffect(() => glideLevels(SWITCH_SECONDS), [isOn]);

  useEffect(() => {
    if (latest) glideLevels(SETTLE_SECONDS);
  }, [latest]);

  useEffect(() => {
    if (!isOn || !isPlaying || !songId || loudnessOfSong(songId) !== null) return;
    let isAlive = true;
    const timer = setTimeout(async () => {
      await listenForDisc(songId).catch(() => false);
      if (isAlive && loudnessOfSong(songId) === null) giveUpOn(songId, SETTLE_SECONDS);
    }, LISTEN_AFTER_MS);
    return () => {
      isAlive = false;
      clearTimeout(timer);
    };
  }, [isOn, isPlaying, songId]);
}
