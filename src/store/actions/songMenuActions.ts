/** 歌曲菜单里的几件事。歌单还是存在曲库「歌单」页用的那一份里，格式不变。 */
import { sanitizeSongForStorage } from "@/lib/storage/safeStorage";
import { shownArtist } from "@/lib/library/artistSheet";
import { PLAYLISTS_RESTORED } from "@/lib/library/playlistUndo";
import { usePanelStore } from "@/store/panelStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore } from "@/store/queueStore";
import { useSearchStore } from "@/store/searchStore";
import type { Playlist, Song } from "@/types/song";
import { showToast } from "./uiActions";
import { showUndo } from "./undoActions";

const STORAGE_KEY = "vibe_custom_playlists_v1";

export function queueNext(song: Song): void {
  useQueueStore.getState().insertNext(song);
  showToast(`下一首放《${song.title}》`, "success");
}

export function queueLast(song: Song): void {
  useQueueStore.getState().addToQueue(song);
  showToast(`《${song.title}》加到最后了`, "success");
}

/** 打开这位歌手的那一页：曲库里的歌都在上面 */
export function showArtist(name: string): void {
  shownArtist.set(name);
  usePanelStore.getState().openPanel("artist");
}

/** 去搜索面板找这位歌手：网上的歌在那里 */
export function searchArtist(name: string): void {
  usePanelStore.getState().closePanel("artist");
  useSearchStore.setState({ query: name, searchType: "artist", page: 1 });
  usePanelStore.getState().openPanel("search");
}

export function readPlaylists(): Playlist[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(saved) ? (saved as Playlist[]) : [];
  } catch {
    return [];
  }
}

function save(lists: Playlist[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lists));
  } catch {
    showToast("没存进去，浏览器给的空间满了", "error");
    return false;
  }
  window.dispatchEvent(new Event(PLAYLISTS_RESTORED));
  return true;
}

export function addToPlaylist(playlistId: string, song: Song): void {
  addSongsToPlaylist(playlistId, [song]);
}

/** 一次放进几首；已经在里面的跳过，并说明跳过了几首 */
export function addSongsToPlaylist(playlistId: string, songs: Song[]): void {
  const lists = readPlaylists();
  const playlist = lists.find((item) => item.id === playlistId);
  if (!playlist) return;
  const has = new Set(playlist.songs.map(({ id }) => id));
  const fresh = songs.filter(({ id }) => !has.has(id) && has.add(id));
  const skipped = songs.length - fresh.length;
  if (fresh.length === 0) {
    showToast(`「${playlist.title}」里已经有了`, "info");
    return;
  }
  const added = { ...playlist, songs: [...playlist.songs, ...fresh.map(sanitizeSongForStorage)] };
  if (!save(lists.map((item) => (item === playlist ? added : item)))) return;
  const count = songs.length > 1 ? ` ${fresh.length} 首` : "";
  const note = skipped > 0 ? `，${skipped} 首本来就在里面` : "";
  const freshIds = new Set(fresh.map(({ id }) => id));
  showUndo(`已加进「${playlist.title}」${count}${note}`, () => {
    save(
      readPlaylists().map((item) =>
        item.id === playlistId
          ? { ...item, songs: item.songs.filter(({ id }) => !freshIds.has(id)) }
          : item
      )
    );
  });
}

export function createPlaylistWith(title: string, song: Song): void {
  createPlaylistOf(title, [song], `新建了「${title}」，放进了这首歌`);
}

/** 把一组歌按现在的顺序存成新歌单；没存进去返回 false */
export function createPlaylistOf(title: string, songs: Song[], message: string): boolean {
  const saved = readPlaylists();
  const now = Date.now();
  const library = usePlaylistStore.getState().songs;
  // 第一次存歌单时，把歌单页一直显示着的那张「全部曲库」也存上，不然它会不见
  const lists =
    saved.length > 0
      ? saved
      : [
          {
            id: "default-favorites",
            title: "全部曲库 (默认)",
            cover: library[0]?.cover || "/default-cover.svg",
            songs: library.map(sanitizeSongForStorage),
            createdAt: now,
          },
        ];
  const id = `pl-${now}`;
  const stored = songs.map(sanitizeSongForStorage);
  const cover = stored.find((song) => song.cover)?.cover;
  const made = { id, title, cover, songs: stored, createdAt: now };
  if (!save([...lists, made])) return false;
  showUndo(message, () => {
    save(readPlaylists().filter((item) => item.id !== id));
  });
  return true;
}
