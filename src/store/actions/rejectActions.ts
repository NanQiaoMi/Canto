import { showUndo } from "@/store/actions/undoActions";
import { useRecommendationStore } from "@/store/recommendationStore";
import type { Song } from "@/types/song";

/** 以后不推这首，或者这位歌手的都不推；提示还在时能撤销 */
export function rejectRecommendation(song: Song, scope: "song" | "artist"): void {
  const before = useRecommendationStore.getState().negativeFeedback;
  const entry = {
    songId: song.id,
    // 只不推这首时不记歌手，不然这位歌手的歌全都不出现了
    artist: scope === "artist" ? song.artist : "",
    genre: song.genre,
    createdAt: Date.now(),
  };
  useRecommendationStore.setState({
    negativeFeedback: [...before.filter(({ songId }) => songId !== song.id), entry].slice(-200),
  });
  const what = scope === "artist" ? `${song.artist}的歌` : `《${song.title}》`;
  showUndo(`以后不推${what}`, () => useRecommendationStore.setState({ negativeFeedback: before }));
}
