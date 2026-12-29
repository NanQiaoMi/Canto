/** 逐首试能不能放。换到别的页也接着试；结果只在这次打开里留着 */
import { checkSongs, collectSongs, type SongPlace } from "@/lib/library/checkSongs";
import { readSavedPlaylists } from "@/lib/library/savedPlaylists";
import { songKey } from "@/lib/library/songSwaps";
import { isLocalSong } from "@/lib/search/onlineSearch";
import { createSignal } from "@/lib/state/signal";
import { getStoredMusicIds } from "@/services/localMusicStorage";
import { canPlay, forgetPlayability } from "@/services/playability";
import { findReplacement } from "@/services/songReplacements";
import { useFavoritesStore } from "@/store/favoritesStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import type { Song } from "@/types/song";
import { changeLibrary } from "./libraryActions";
import { showToast } from "./uiActions";

export interface BadSong extends SongPlace {
  key: string;
  /** 还在找别的来源；null 是找过了没有 */
  found: Song | null | undefined;
}

export interface SongCheck {
  state: "idle" | "running" | "stopped" | "done";
  done: number;
  total: number;
  bad: BadSong[];
}

const IDLE: SongCheck = { state: "idle", done: 0, total: 0, bad: [] };
export const songCheck = createSignal<SongCheck>(IDLE);
const update = (next: Partial<SongCheck>) => songCheck.set({ ...songCheck.get(), ...next });

let running: AbortController | null = null;

/** 要试的歌：网上的全部，下载过的不用试；withFiles 时也看导入的文件还在不在 */
export function songsToCheck(withFiles: boolean): SongPlace[] {
  const { isSongOffline } = useOfflineDownloadStore.getState();
  return collectSongs(
    usePlaylistStore.getState().songs,
    readSavedPlaylists(),
    useFavoritesStore.getState().favorites
  ).filter(({ song }) => (isLocalSong(song) ? withFiles : !isSongOffline(song.id)));
}

export async function startSongCheck(withFiles: boolean): Promise<void> {
  if (!navigator.onLine) {
    showToast("现在没连上网，试出来全是放不了。连上再试", "error");
    return;
  }
  running?.abort();
  const controller = new AbortController();
  running = controller;
  const { signal } = controller;
  const items = songsToCheck(withFiles);
  songCheck.set({ ...IDLE, state: "running", total: items.length });
  forgetPlayability();

  const files = await getStoredMusicIds().catch(() => null);
  if (signal.aborted) return;
  const hasFile = ({ id, audioUrl }: Song) =>
    !files || !audioUrl?.startsWith("stored://") || files.has(audioUrl.slice(9) || id);
  const localSongs = usePlaylistStore
    .getState()
    .songs.filter((song) => isLocalSong(song) && hasFile(song));

  await checkSongs(items, {
    signal,
    isOk: async ({ song }) => (isLocalSong(song) ? hasFile(song) : canPlay(song, signal)),
    onDone: (done) => update({ done }),
    onBad: async (item) => {
      const key = songKey(item.song);
      update({ bad: [...songCheck.get().bad, { ...item, key, found: undefined }] });
      const found = await findReplacement(item.song, localSongs, signal).catch(() => null);
      update({
        bad: songCheck
          .get()
          .bad.map((bad) => (bad.key === key ? { ...bad, found: found ?? null } : bad)),
      });
    },
  });
  if (running === controller) update({ state: signal.aborted ? "stopped" : "done" });
}

export function stopSongCheck(): void {
  running?.abort();
  // 找到一半的不算找过了
  update({
    state: "stopped",
    bad: songCheck.get().bad.map((bad) => ({ ...bad, found: bad.found ?? null })),
  });
}

function settle(songs: BadSong[], change: (bad: BadSong) => Song | null, message: string): void {
  const before = songCheck.get().bad;
  const keys = new Set(songs.map(({ key }) => key));
  const isChanged = changeLibrary(new Map(songs.map((bad) => [bad.key, change(bad)])), message, {
    onUndo: () => {
      const now = songCheck.get().bad;
      const back = before.filter((bad) => keys.has(bad.key));
      update({ bad: [...back, ...now.filter(({ key }) => !keys.has(key))] });
    },
  });
  if (isChanged) update({ bad: before.filter(({ key }) => !keys.has(key)) });
}

/** 换成找到的那首，在哪几处用到就一起换 */
export function swapBadSongs(songs: BadSong[]): void {
  const ready = songs.filter(({ found }) => found);
  if (ready.length === 0) return;
  settle(
    ready,
    ({ found }) => found ?? null,
    ready.length > 1 ? `换好了 ${ready.length} 首` : `《${ready[0].song.title}》换好了`
  );
}

export const dropBadSong = (bad: BadSong): void =>
  settle([bad], () => null, `已拿掉《${bad.song.title}》`);
