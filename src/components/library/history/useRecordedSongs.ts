import { useCallback, useMemo } from "react";
import { hasPlayableAudioSource } from "@/lib/audio/playableAudioSource";
import { peekListeningHistory } from "@/lib/stats/listeningHistory";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore } from "@/store/queueStore";
import type { Song } from "@/types/song";

export interface RecordedSong {
  song: Song;
  isPlayable: boolean;
}

/** 日志只记歌的编号：先到曲库里找，再到播放记录里找。都没有就不知道是哪首了 */
export function useRecordedSongs() {
  const library = usePlaylistStore((state) => state.songs);
  const recent = useQueueStore((state) => state.history);
  const known = useMemo(() => {
    const byId = new Map<string, Song>();
    for (const { playedAt: _, ...song } of recent) byId.set(song.id, { ...song, source: "local" });
    // 播放记录里写着来自哪个平台，网上的歌才能重新取到
    for (const { song } of Object.values(peekListeningHistory())) byId.set(song.id, song);
    for (const song of library) byId.set(song.id, song);
    return byId;
  }, [library, recent]);
  return useCallback(
    (id: string): RecordedSong | null => {
      const song = known.get(id);
      return song ? { song, isPlayable: hasPlayableAudioSource(song) } : null;
    },
    [known]
  );
}
