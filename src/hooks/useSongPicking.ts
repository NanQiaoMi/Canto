import { useCallback, useMemo, useRef, useState } from "react";
import type { Song } from "@/types/song";

/** 不同平台的编号会撞上，要连平台一起认 */
export const songKey = ({ id, source }: Song): string => `${source ?? ""}:${id}`;

/** 在一份清单里挑几首：点一首选一首，按住 Shift 再点选中间一段 */
export function useSongPicking(songs: Song[]) {
  /** null 是没在挑 */
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const lastRef = useRef<string | null>(null);

  const pickedSongs = useMemo(
    () => (picked ? songs.filter((song) => picked.has(songKey(song))) : []),
    [songs, picked]
  );
  const isAll = songs.length > 0 && pickedSongs.length === songs.length;

  const pick = useCallback(
    (song: Song, isRange = false) => {
      const key = songKey(song);
      const from = songs.findIndex((item) => songKey(item) === lastRef.current);
      const to = songs.findIndex((item) => songKey(item) === key);
      lastRef.current = key;
      setPicked((current) => {
        const next = new Set(current);
        if (isRange && from >= 0) {
          const range = songs.slice(Math.min(from, to), Math.max(from, to) + 1);
          for (const item of range) next.add(songKey(item));
        } else if (!next.delete(key)) next.add(key);
        return next;
      });
    },
    [songs]
  );

  const pickAll = useCallback(() => setPicked(new Set(songs.map(songKey))), [songs]);
  const start = useCallback(() => setPicked(new Set()), []);
  const stop = useCallback(() => {
    lastRef.current = null;
    setPicked(null);
  }, []);

  return {
    picked,
    pickedSongs,
    isAll,
    pick,
    pickAll,
    start,
    stop,
  };
}
