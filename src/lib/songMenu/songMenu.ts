import type { MouseEvent } from "react";
import { createSignal } from "@/lib/state/signal";
import type { Song } from "@/types/song";

export interface SongMenuItem {
  label: string;
  run: () => void;
}

export interface SongMenuOptions {
  /** 接在「下一首放、加到最后、加进歌单、看歌手」前后的几项，这一处才有的 */
  before?: SongMenuItem[];
  after?: SongMenuItem[];
  /** 已经排在「接着放」里的歌是挪位置，不是再加一首；传 null 就不出现这一项 */
  playNext?: (() => void) | null;
  playLast?: (() => void) | null;
}

export interface SongMenuRequest {
  song: Song;
  x: number;
  y: number;
  options: SongMenuOptions;
}

/** 全站只有一张歌曲菜单（components/paper/SongMenu.tsx），同一时间只开在一处 */
export const songMenu = createSignal<SongMenuRequest | null>(null);

export function openSongMenu(event: MouseEvent, song: Song, options: SongMenuOptions = {}): void {
  // 正拿着这行排序，或在输入框里点右键：不归这里管
  if (event.defaultPrevented) return;
  if ((event.target as Element).closest("input, textarea, select")) return;
  event.preventDefault();
  event.stopPropagation();
  songMenu.set({ song, x: event.clientX, y: event.clientY, options });
}

/** 摊在一行歌上：右键、菜单键和手机上的长按都会打开它的菜单 */
export const songMenuProps = (song: Song, options?: SongMenuOptions) => ({
  "data-song-menu": "",
  onContextMenu: (event: MouseEvent) => openSongMenu(event, song, options),
});
