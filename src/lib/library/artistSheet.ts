import { createSignal } from "@/lib/state/signal";

/** 歌手页正在看哪一位；从歌曲菜单打开时写进来，不落盘 */
export const shownArtist = createSignal<string | null>(null);
