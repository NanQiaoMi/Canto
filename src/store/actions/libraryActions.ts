/** 从曲库拿掉或换掉几首歌。歌单、喜欢的歌和「接着放」跟着一起改，5 秒内能撤销。 */
import { readSavedPlaylists, writeSavedPlaylists } from "@/lib/library/savedPlaylists";
import { PLAYLISTS_RESTORED } from "@/lib/library/playlistUndo";
import { songKey, swapSongs, undoSongs, type SongSwaps } from "@/lib/library/songSwaps";
import { sanitizeSongForStorage } from "@/lib/storage/safeStorage";
import { keepAfterAll, markForRemoval, removeNow } from "@/services/pendingRemovals";
import { useFavoritesStore } from "@/store/favoritesStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore } from "@/store/queueStore";
import type { Playlist, Song } from "@/types/song";
import { showToast } from "./uiActions";
import { showUndo } from "./undoActions";

const isStored = (song: Song) => Boolean(song.audioUrl?.startsWith("stored://"));

function setLibrary(songs: Song[], recentPlayed: Song[]): void {
  usePlaylistStore.setState({ songs, filteredSongs: songs, recentPlayed });
}

/** 正在放的那首不动位置，放完为止 */
function setQueue(change: (songs: Song[]) => Song[]): void {
  useQueueStore.setState((state) => {
    const queue = change(state.queue);
    if (queue === state.queue) return state;
    const playing = state.queue[state.currentIndex];
    const at = playing ? queue.findIndex((song) => songKey(song) === songKey(playing)) : -1;
    return { queue, currentIndex: at >= 0 ? at : Math.min(state.currentIndex, queue.length - 1) };
  });
}

function savePlaylists(lists: Playlist[]): boolean {
  if (!writeSavedPlaylists(lists)) return false;
  window.dispatchEvent(new Event(PLAYLISTS_RESTORED));
  return true;
}

interface ChangeOptions {
  /** 歌单、喜欢的歌和「接着放」里的不动；给一组 songKey 就只有这几首不动 */
  onlyLibrary?: boolean | ReadonlySet<string>;
  onUndo?: () => void;
}

/** 没改成返回 false，什么都没动 */
export function changeLibrary(
  swaps: SongSwaps,
  message: string,
  { onlyLibrary, onUndo }: ChangeOptions = {}
): boolean {
  const elsewhere = new Map(
    [...swaps].filter(([key]) => !(onlyLibrary instanceof Set ? onlyLibrary.has(key) : onlyLibrary))
  );
  const saved = new Map(
    [...elsewhere].map(([key, song]) => [key, song && sanitizeSongForStorage(song)])
  );
  const lists = saved.size === 0 ? [] : readSavedPlaylists();
  const nextLists = lists.map((list) => {
    const songs = swapSongs(list.songs ?? [], saved);
    return songs === list.songs ? list : { ...list, songs };
  });
  const changed = new Set(
    nextLists.filter((list, index) => list !== lists[index]).map((l) => l.id)
  );
  if (changed.size > 0 && !savePlaylists(nextLists)) {
    showToast("没改成，浏览器给的空间满了。先清掉一些缓存再试", "error");
    return false;
  }

  const { songs, recentPlayed } = usePlaylistStore.getState();
  const nextSongs = swapSongs(songs, swaps);
  const nextRecent = swapSongs(recentPlayed, swaps);
  setLibrary(nextSongs, nextRecent);

  const { favorites } = useFavoritesStore.getState();
  const nextFavorites = swapSongs(favorites, saved);
  if (nextFavorites !== favorites) useFavoritesStore.setState({ favorites: nextFavorites });

  const playing = usePlayerStore.getState().currentSong;
  const inQueue = new Map([...elsewhere].filter(([key]) => !playing || key !== songKey(playing)));
  const { queue } = useQueueStore.getState();
  setQueue((current) => swapSongs(current, inQueue));
  const nextQueue = useQueueStore.getState().queue;

  const storedIds = songs
    .filter((song) => swaps.has(songKey(song)) && isStored(song))
    .map((s) => s.id);
  markForRemoval(storedIds);

  const undo = () => {
    onUndo?.();
    keepAfterAll(storedIds);
    const library = usePlaylistStore.getState();
    setLibrary(
      undoSongs(songs, nextSongs, library.songs),
      undoSongs(recentPlayed, nextRecent, library.recentPlayed)
    );
    useFavoritesStore.setState((state) => ({
      favorites: undoSongs(favorites, nextFavorites, state.favorites),
    }));
    if (nextQueue !== queue) setQueue((current) => undoSongs(queue, nextQueue, current));
    if (changed.size === 0) return;
    const before = new Map(lists.map((list) => [list.id, list.songs]));
    const after = new Map(nextLists.map((list) => [list.id, list.songs]));
    savePlaylists(
      readSavedPlaylists().map((list) =>
        changed.has(list.id)
          ? { ...list, songs: undoSongs(before.get(list.id)!, after.get(list.id)!, list.songs) }
          : list
      )
    );
  };

  const isElsewhere = changed.size > 0 || nextFavorites !== favorites;
  showUndo(isElsewhere ? `${message}，歌单和喜欢的歌里也改好了` : message, undo, () => {
    // 这几秒里又导入了同一首，就不删了
    const back = new Set(
      usePlaylistStore
        .getState()
        .songs.filter(isStored)
        .map(({ id }) => id)
    );
    keepAfterAll(storedIds.filter((id) => back.has(id)));
    void removeNow(storedIds.filter((id) => !back.has(id))).then((failed) => {
      if (failed > 0) showToast(`${failed} 首没删干净，下次打开时会再删一次`, "error");
    });
  });
  return true;
}

/** 导入的歌拿掉后文件就没了，歌单里留着也放不了，一起拿掉；网上的歌只从曲库里拿掉 */
export const removeFromLibrary = (song: Song): boolean =>
  changeLibrary(new Map([[songKey(song), null]]), `已从曲库拿掉《${song.title}》`, {
    onlyLibrary: !isStored(song),
  });

/** 几首一起拿掉。和一首一首拿一样：网上的歌还留在歌单里 */
export const removeSongsFromLibrary = (songs: readonly Song[]): boolean =>
  changeLibrary(
    new Map(songs.map((song) => [songKey(song), null])),
    `已从曲库拿掉 ${songs.length} 首`,
    { onlyLibrary: new Set(songs.filter((song) => !isStored(song)).map(songKey)) }
  );
