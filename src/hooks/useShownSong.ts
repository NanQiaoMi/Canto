import { useSyncExternalStore } from "react";
import { usePlayerStore } from "@/store/playerStore";
import type { Song } from "@/types/song";

/**
 * 画面上正在展示的歌。
 *
 * 声音切歌是立刻的；画面要先把新封面的颜色取好，再连同歌名、封面一起换上，
 * 否则会看到新歌名配旧颜色。所以首页、播放页、全屏歌词的“大画面”读这里，
 * 控制与播放逻辑仍读 playerStore。唯一写入方是 useCoverInk。
 */
let shown: Song | null = null;
let managed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export const getShownSong = () => shown;

export function setShownSong(song: Song | null): void {
  managed = true;
  if (shown === song) return;
  shown = song;
  emit();
}

/** 没人负责换场时（组件单独渲染），直接等于当前歌曲 */
export function releaseShownSong(): void {
  managed = false;
  shown = null;
  emit();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useShownSong(): Song | null {
  const current = usePlayerStore((state) => state.currentSong);
  const isManaged = useSyncExternalStore(
    subscribe,
    () => managed,
    () => false
  );
  const song = useSyncExternalStore(subscribe, getShownSong, () => null);
  return isManaged ? song : current;
}
