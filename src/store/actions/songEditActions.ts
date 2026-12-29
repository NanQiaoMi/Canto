/** 改一首歌的歌名、封面、歌词。导入的歌连自己的记录一起改，下次打开还在 */
import { deleteCoverFromCache } from "@/services/coverCache";
import { getStoredMusic, saveMusicFile } from "@/services/localMusicStorage";
import { usePlaylistStore } from "@/store/playlistStore";
import type { Song } from "@/types/song";
import { isPlaceholderCover } from "@/utils/placeholderCover";
import { showToast } from "./uiActions";

/** 没写进记录返回 false，这次打开里照样是改过的样子 */
export async function editSong(id: string, changes: Partial<Song>): Promise<boolean> {
  const { songs, updateSong } = usePlaylistStore.getState();
  const before = songs.find((song) => song.id === id);
  updateSong(id, changes);
  if (!before?.audioUrl?.startsWith("stored://")) return true;
  const now = { ...before, ...changes };
  try {
    const record = await getStoredMusic(id);
    if (!record) return true;
    const isNewCover = now.cover !== before.cover && !isPlaceholderCover(now.cover);
    await saveMusicFile({
      ...record,
      title: now.title,
      artist: now.artist,
      album: now.album ?? "",
      duration: now.duration,
      lyrics: now.lyrics,
      coverData: isNewCover ? now.cover : record.coverData,
    });
    // 从前存过的那张不能再盖回来
    if (isNewCover) await deleteCoverFromCache(id).catch(() => undefined);
    return true;
  } catch {
    showToast(
      `《${now.title}》这次改好了，但没存进去，刷新后会变回来。看看空间是不是满了`,
      "error"
    );
    return false;
  }
}
