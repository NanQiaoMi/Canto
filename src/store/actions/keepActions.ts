/** 收进曲库：网上的歌记在曲库里，刷新后还在。5 秒内能撤销 */
import { isKeepable, writeKeptSongs } from "@/lib/library/keptSongs";
import { undoSongs } from "@/lib/library/songSwaps";
import { usePlaylistStore } from "@/store/playlistStore";
import type { Song } from "@/types/song";
import { showToast } from "./uiActions";
import { showUndo } from "./undoActions";

/** 没收成返回 false，什么都没动 */
export function keepSongs(songs: readonly Song[]): boolean {
  const { songs: library, libraryLoadStatus, importSongs } = usePlaylistStore.getState();
  if (libraryLoadStatus !== "ready") {
    showToast("曲库还没读出来，等一下再收", "error");
    return false;
  }
  const has = new Set(library.map(({ id }) => id));
  const now = Date.now();
  const fresh = songs
    .filter((song) => isKeepable(song) && !has.has(song.id) && has.add(song.id))
    .map((song): Song => ({ ...song, addedAt: now, alternateSources: undefined }));
  if (fresh.length === 0) {
    showToast(songs.length > 1 ? "这些歌本来就在曲库里" : "这首本来就在曲库里", "info");
    return true;
  }
  if (!writeKeptSongs([...library, ...fresh])) {
    showToast("没收进去，浏览器给的空间满了。去「存储」清一清再试", "error");
    return false;
  }
  importSongs(fresh);

  const there = songs.length - fresh.length;
  const said =
    songs.length === 1
      ? `《${fresh[0].title}》收进曲库了`
      : `收进曲库 ${fresh.length} 首${there > 0 ? `，${there} 首本来就在` : ""}`;
  const after = usePlaylistStore.getState().songs;
  showUndo(said, () => {
    // 第一次收时示例歌会让开，撤销后也要回来
    const back = undoSongs(library, after, usePlaylistStore.getState().songs);
    usePlaylistStore.setState({ songs: back, filteredSongs: back });
  });
  return true;
}
