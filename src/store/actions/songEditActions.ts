/**
 * 改歌名、歌手、专辑、封面、歌词。曲库、歌单、喜欢的歌、「接着放」和正在放的那首一起改；
 * 导入的歌连自己的记录一起改，下次打开还在。
 */
import { readSavedPlaylists, writeSavedPlaylists } from "@/lib/library/savedPlaylists";
import { PLAYLISTS_RESTORED } from "@/lib/library/playlistUndo";
import { songKey } from "@/lib/library/songSwaps";
import { sanitizeSongForStorage } from "@/lib/storage/safeStorage";
import { deleteCoverFromCache } from "@/services/coverCache";
import { getStoredMusic, saveMusicFile } from "@/services/localMusicStorage";
import { useFavoritesStore } from "@/store/favoritesStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore } from "@/store/queueStore";
import type { Song } from "@/types/song";
import { createPlaceholderCover, isPlaceholderCover } from "@/utils/placeholderCover";
import { showToast } from "./uiActions";
import { showUndo } from "./undoActions";

const FIELDS = ["title", "artist", "album", "cover", "lyrics", "duration"] as const;
export type SongEdit = Partial<Pick<Song, (typeof FIELDS)[number]>>;
/** 按 songKey 记，哪首改什么 */
type Edits = ReadonlyMap<string, SongEdit>;

/** 存一遍要好一会儿的数量，要提醒先别关页面 */
const MANY = 20;

const isRealCover = (cover?: string) =>
  Boolean(cover) && !isPlaceholderCover(cover) && !cover!.includes("default-cover");

/** 只留真的变了的；自动画的封面跟着新歌名重画 */
function changesOf(before: Song, wanted: SongEdit): SongEdit {
  const edit: SongEdit = {};
  for (const field of FIELDS) {
    if (field in wanted && wanted[field] !== before[field]) {
      Object.assign(edit, { [field]: wanted[field] });
    }
  }
  const isRenamed = edit.title !== undefined || edit.artist !== undefined;
  if (isRenamed && !edit.cover && isPlaceholderCover(before.cover)) {
    edit.cover = createPlaceholderCover(edit.title ?? before.title, edit.artist ?? before.artist);
  }
  return edit;
}

function patch(songs: Song[], edits: Edits): Song[] {
  if (!songs.some((song) => edits.has(songKey(song)))) return songs;
  return songs.map((song) => {
    const edit = edits.get(songKey(song));
    return edit ? { ...song, ...edit } : song;
  });
}

/** 存着的歌单和喜欢的歌不带歌词和大封面 */
function forSaved(edits: Edits): Edits {
  const saved = new Map<string, SongEdit>();
  for (const [key, { lyrics: _lyrics, ...edit }] of edits) {
    if (edit.cover) edit.cover = sanitizeSongForStorage({ ...edit, id: key } as Song).cover;
    if (Object.keys(edit).length > 0) saved.set(key, edit);
  }
  return saved;
}

/** 界面上马上变。歌单没写进去时返回 false */
function show(edits: Edits): boolean {
  usePlaylistStore.setState(({ songs, recentPlayed }) => {
    const next = patch(songs, edits);
    return { songs: next, filteredSongs: next, recentPlayed: patch(recentPlayed, edits) };
  });
  const { queue } = useQueueStore.getState();
  const nextQueue = patch(queue, edits);
  if (nextQueue !== queue) useQueueStore.setState({ queue: nextQueue });

  const { currentSong, setCurrentSong } = usePlayerStore.getState();
  const playing = currentSong && edits.get(songKey(currentSong));
  if (playing) setCurrentSong({ ...currentSong, ...playing });

  const saved = forSaved(edits);
  if (saved.size === 0) return true;
  const { favorites } = useFavoritesStore.getState();
  const nextFavorites = patch(favorites, saved);
  if (nextFavorites !== favorites) useFavoritesStore.setState({ favorites: nextFavorites });

  let isChanged = false;
  const lists = readSavedPlaylists().map((list) => {
    const songs = patch(list.songs ?? [], saved);
    if (songs === list.songs || songs.length === 0) return list;
    isChanged = true;
    return { ...list, songs };
  });
  if (!isChanged) return true;
  if (!writeSavedPlaylists(lists)) return false;
  window.dispatchEvent(new Event(PLAYLISTS_RESTORED));
  return true;
}

async function writeRecord(id: string, edit: SongEdit): Promise<void> {
  const record = await getStoredMusic(id);
  if (!record) return;
  const { cover, ...rest } = edit;
  await saveMusicFile({
    ...record,
    ...rest,
    album: rest.album ?? record.album,
    coverData: cover === undefined ? record.coverData : isRealCover(cover) ? cover : undefined,
  });
  // 从前存过的那张不能再盖回来
  if (cover !== undefined) await deleteCoverFromCache(id).catch(() => undefined);
}

/** 一批写完再写下一批：刚改完就撤销，后写的要盖住先写的 */
let writing: Promise<unknown> = Promise.resolve();

function writeRecords(stored: readonly (readonly [Song, SongEdit])[]): Promise<number> {
  const run = async () => {
    let failed = 0;
    for (const [{ id }, edit] of stored) {
      await writeRecord(id, edit).catch(() => (failed += 1));
    }
    return failed;
  };
  const result = writing.then(run);
  writing = result;
  return result;
}

/** 说清楚没存进去会怎样。都存好了返回 true */
async function apply(changed: readonly (readonly [Song, SongEdit])[]): Promise<boolean> {
  const isListed = show(new Map(changed.map(([song, edit]) => [songKey(song), edit])));
  const stored = changed.filter(([song]) => song.audioUrl?.startsWith("stored://"));
  const failed = stored.length > 0 ? await writeRecords(stored) : 0;
  if (failed === 0 && isListed) return true;
  const which =
    failed === 0
      ? "歌单里的没改成"
      : changed.length === 1
        ? `《${changed[0][1].title ?? changed[0][0].title}》没存进去，刷新后会变回来`
        : `${failed} 首没存进去，刷新后会变回来`;
  showToast(`${which}。空间可能满了，去「存储」清一清再改`, "error");
  return false;
}

function pickChanged(
  songs: readonly Song[],
  editOf: (song: Song) => SongEdit
): (readonly [Song, SongEdit])[] {
  return songs.flatMap((song) => {
    const edit = changesOf(song, editOf(song));
    return Object.keys(edit).length > 0 ? [[song, edit] as const] : [];
  });
}

/** 改一首，不带撤销。没写进记录返回 false，这次打开里照样是改过的样子 */
export async function editSong(id: string, changes: SongEdit): Promise<boolean> {
  const song = usePlaylistStore.getState().songs.find((item) => item.id === id);
  if (!song) return true;
  const changed = pickChanged([song], () => changes);
  return changed.length === 0 || apply(changed);
}

/** 几首歌一起改，说一句改了几首，5 秒内能撤销。返回真的改了几首 */
export function editSongs(songs: readonly Song[], editOf: (song: Song) => SongEdit): number {
  const changed = pickChanged(songs, editOf);
  if (changed.length === 0) return 0;
  const back = changed.map(([song, edit]) => {
    const before: SongEdit = {};
    for (const field of FIELDS) {
      if (field in edit) Object.assign(before, { [field]: song[field] });
    }
    return [song, before] as const;
  });
  void apply(changed);
  const isSlow = changed.filter(([song]) => song.audioUrl?.startsWith("stored://")).length > MANY;
  const said =
    changed.length === 1
      ? `《${changed[0][1].title ?? changed[0][0].title}》改好了`
      : `改好了 ${changed.length} 首${isSlow ? "，还在存，先别关页面" : ""}`;
  showUndo(said, () => void apply(back));
  return changed.length;
}
