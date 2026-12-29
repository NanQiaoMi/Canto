import { useEffect, useState } from "react";
import { listenForDisc, peekLoudness } from "@/services/discEngraver";
import type { Song } from "@/types/song";

const POINTS = 256;

/** 一万多个响度压成几百个，够画一条线 */
function shrink(loudness: Uint8Array): number[] {
  const step = loudness.length / POINTS;
  return Array.from({ length: POINTS }, (_, i) => {
    const part = loudness.subarray(Math.floor(i * step), Math.floor((i + 1) * step));
    return part.reduce((sum, value) => sum + value, 0) / Math.max(1, part.length) / 255;
  });
}

/** 一首一首听本机里有的歌，听好一首给一首；没有本机音频的不在里面，也不为它联网 */
export function useSongSounds(songs: Song[]): ReadonlyMap<string, ArrayLike<number>> {
  const [sounds, setSounds] = useState<ReadonlyMap<string, ArrayLike<number>>>(new Map());
  const wanted = songs.map(({ id }) => String(id)).join("\n");
  useEffect(() => {
    let isAlive = true;
    void (async () => {
      for (const id of wanted.split("\n").filter(Boolean)) {
        await listenForDisc(id).catch(() => false);
        if (!isAlive) return;
        const loudness = peekLoudness(id);
        if (loudness) setSounds((before) => new Map(before).set(id, shrink(loudness)));
      }
    })();
    return () => {
      isAlive = false;
    };
  }, [wanted]);
  return sounds;
}
