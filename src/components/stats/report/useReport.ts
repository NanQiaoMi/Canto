import { useEffect, useMemo, useState } from "react";
import { engraveDiscPicture, type DiscPicture } from "@/components/social/PaperPosters";
import { peekListeningHistory, readArtistPlays } from "@/lib/stats/listeningHistory";
import { buildReport, type ReportSong, type ReportSpan } from "@/lib/stats/report";
import { useEmotionStore } from "@/store/emotionStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useStatsAchievementsStore } from "@/store/statsAchievementsStore";
import type { Song } from "@/types/song";

/** 三段时间的报告。开着的时候每多记一次播放就重算 */
export function useReport(span: ReportSpan) {
  const stats = useStatsAchievementsStore((state) => state.listeningStats);
  const emotionMap = useEmotionStore((state) => state.emotionMap);
  const points = useEmotionStore((state) => state.points);
  return useMemo(() => {
    const places = new Map(points.map((point) => [point.id, point]));
    return buildReport({
      span,
      history: peekListeningHistory(),
      artistPlays: readArtistPlays(),
      stats,
      placeOf: (id) => emotionMap[id] ?? places.get(id),
    });
  }, [span, stats, emotionMap, points]);
}

/** 记录里只有歌名和歌手；要放、要封面，先到曲库里找。本地的歌删掉以后就放不了 */
export function useFindSong() {
  const library = usePlaylistStore((state) => state.songs);
  return useMemo(() => {
    const byId = new Map(library.map((song) => [song.id, song]));
    return ({ song }: ReportSong): Song | null =>
      byId.get(song.id) ?? (["local", "upload"].includes(song.source) ? null : song);
  }, [library]);
}

/** 日志里只记了歌的编号：先到曲库里找，网上的歌再到播放记录里找 */
export function useLibrarySong() {
  const library = usePlaylistStore((state) => state.songs);
  return useMemo(() => {
    const byId = new Map<string, Song>();
    for (const { song } of Object.values(peekListeningHistory())) {
      if (!["local", "upload"].includes(song.source)) byId.set(song.id, song);
    }
    for (const song of library) byId.set(song.id, song);
    return (songId: string): Song | undefined => byId.get(songId);
  }, [library]);
}

/** 刻一张唱片当封面，连同它的颜色 */
export function useDiscPicture(song: Song | undefined): DiscPicture | null {
  const [disc, setDisc] = useState<(DiscPicture & { id: string }) | null>(null);
  const { id, cover, title, artist } = song ?? {};
  useEffect(() => {
    if (!id) return;
    let isAlive = true;
    void engraveDiscPicture({ id, cover, title, artist }).then((made) => {
      if (isAlive) setDisc(made && { ...made, id });
    });
    return () => {
      isAlive = false;
    };
  }, [id, cover, title, artist]);
  return disc?.id === id ? disc : null;
}
