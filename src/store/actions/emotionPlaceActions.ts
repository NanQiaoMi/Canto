/** 在情绪矩阵里自己挪一首歌的位置，都能撤销 */
import { saveSongEmotions } from "@/services/metadataStorage";
import { useEmotionStore } from "@/store/emotionStore";
import { usePlaylistStore } from "@/store/playlistStore";
import type { EmotionCoordinate } from "@/types/emotion";
import { showToast } from "./uiActions";
import { showUndo } from "./undoActions";

/** 给 undefined 就是忘掉存着的位置，重新按节拍和歌词估 */
function writeCoordinate(songId: string, coordinate: EmotionCoordinate | undefined): void {
  const { setEmotionMap, initializePoints, emotionMap } = useEmotionStore.getState();
  const { [songId]: _old, ...rest } = emotionMap;
  const map = coordinate ? { ...rest, [songId]: coordinate } : rest;
  setEmotionMap(map);
  initializePoints(usePlaylistStore.getState().songs);
  saveSongEmotions(map).catch(() => showToast("位置没存进去，浏览器给的空间满了", "error"));
}

/** 自己标一首歌的位置。之后「重新估」和「让 AI 看」都不动它 */
export function placeSong(songId: string, title: string, x: number, y: number): void {
  const before = useEmotionStore.getState().emotionMap[songId];
  const inside = (value: number) => Math.max(-1, Math.min(1, value));
  writeCoordinate(songId, {
    ...(before?.description ? { description: before.description } : {}),
    x: inside(x),
    y: inside(y),
    source: "manual",
  });
  showUndo(`《${title}》换了位置`, () => writeCoordinate(songId, before));
}

export function forgetPlace(songId: string, title: string): void {
  const before = useEmotionStore.getState().emotionMap[songId];
  writeCoordinate(songId, undefined);
  showUndo(`《${title}》回到了估的位置`, () => writeCoordinate(songId, before));
}
