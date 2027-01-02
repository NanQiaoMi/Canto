import { create } from "zustand";
import { songsData, searchSongs, filterSongsByArtist, filterSongsByAlbum } from "@/data/songsData";
import { isLocalSong } from "@/lib/search/onlineSearch";
import { readLibraryRecords } from "@/services/pendingRemovals";
import { getCoverFromCache, saveCoverToCache, deleteCoverFromCache } from "@/services/coverCache";
import { followLibrary, withKeptSongs } from "@/lib/library/keptSongs";
import { Song } from "@/types/song";
import { describeLoadError, storedMusicToSong } from "@/utils/storedMusicToSong";

export type { Song };

export interface PlaylistState {
  songs: Song[];
  selectedSong: Song | null;
  searchQuery: string;
  filteredSongs: Song[];
  selectedSongIds: Set<string>;
  /** 曲库（IndexedDB）读取状态；失败时不回落 demo，由界面给出错误条与重试。 */
  libraryLoadStatus: "idle" | "loading" | "ready" | "error";
  libraryLoadError: string | null;

  initializePlaylist: () => Promise<void>;
  addSong: (song: Song) => void;
  removeSong: (songId: string) => void;
  updateSong: (songId: string, updates: Partial<Song>) => void;
  setSelectedSong: (song: Song | null) => void;
  searchSongs: (query: string) => void;
  filterByArtist: (artist: string) => void;
  filterByAlbum: (album: string) => void;
  clearFilters: () => void;
  importSongs: (songs: Song[]) => void;
  exportSongs: () => Song[];
  selectSong: (songId: string) => void;
  selectAllSongs: () => void;
  deselectAllSongs: () => void;
  areAllSongsSelected: () => boolean;
  getSelectedSongs: () => Song[];
  removeSelectedSongs: () => void;
}

export const usePlaylistStore = create<PlaylistState>((set, get) => ({
  songs: [],
  selectedSong: null,
  searchQuery: "",
  filteredSongs: [],
  selectedSongIds: new Set<string>(),
  libraryLoadStatus: "idle",
  libraryLoadError: null,

  initializePlaylist: async () => {
    const songsDataLength = songsData.length;
    const demoSongs = songsData.map((song, index) => ({
      ...song,
      addedAt: Date.now() - (songsDataLength - index) * 86400000,
      playCount: 0, // demo 歌没有真实播放记录；以前每次启动随机，污染统计与推荐
    }));

    set({ libraryLoadStatus: "loading", libraryLoadError: null });
    let storedSongs: Song[];
    try {
      const stored = await readLibraryRecords();
      storedSongs = withKeptSongs(stored.map(storedMusicToSong));
    } catch (error) {
      console.error("Error loading stored music:", error);
      // 读取失败时不回落 demo：否则用户会以为自己的曲库被清空、被示例歌替换。
      set({ libraryLoadStatus: "error", libraryLoadError: describeLoadError(error) });
      return;
    }

    const allSongs = storedSongs.length > 0 ? storedSongs : demoSongs;

    // Optimization: Immediately set songs before doing heavy cover cache checks
    // This allows the UI to show the list instantly with default covers
    set({
      songs: allSongs,
      filteredSongs: allSongs,
      libraryLoadStatus: "ready",
      libraryLoadError: null,
    });

    // Background task: Update covers from cache asynchronously without blocking the main thread
    (async () => {
      const CHUNK_SIZE = 20;
      for (let i = 0; i < allSongs.length; i += CHUNK_SIZE) {
        const chunk = allSongs.slice(i, i + CHUNK_SIZE);
        const chunkWithCovers = await Promise.all(
          chunk.map(async (song) => {
            if (song.source === "local" && song.cover && song.cover.length > 1000) {
              return song;
            }

            const cachedCover = await getCoverFromCache(song.id);
            if (cachedCover) {
              return { ...song, cover: cachedCover };
            }

            if (song.cover && !song.cover.startsWith("data:") && !song.cover.startsWith("blob:")) {
              saveCoverToCache(song.id, song.cover, song.cover).catch(() => {});
            }

            return song;
          })
        );

        set((state) => {
          const newSongs = [...state.songs];
          chunkWithCovers.forEach((song) => {
            const existingIndex = newSongs.findIndex((existingSong) => existingSong.id === song.id);
            if (existingIndex !== -1) {
              newSongs[existingIndex] = song;
            }
          });
          return {
            songs: newSongs,
            filteredSongs: newSongs,
          };
        });

        // Brief pause to allow UI thread to breathe
        await new Promise((r) => setTimeout(r, 0));
      }
    })();
  },

  addSong: (song) =>
    set((state) => {
      const existingSongs = isDemoSong(song) ? state.songs : withoutDemoSongs(state.songs);
      const newSongs = [...existingSongs, song];
      return {
        songs: newSongs,
        filteredSongs: newSongs,
      };
    }),

  removeSong: (songId) =>
    set((state) => {
      const newSongs = state.songs.filter((s) => s.id !== songId);
      deleteCoverFromCache(songId).catch(console.error);
      return {
        songs: newSongs,
        filteredSongs: newSongs,
      };
    }),

  updateSong: (songId, updates) =>
    set((state) => {
      const newSongs = state.songs.map((s) => (s.id === songId ? { ...s, ...updates } : s));
      return {
        songs: newSongs,
        filteredSongs: newSongs,
      };
    }),

  setSelectedSong: (song) => set({ selectedSong: song }),

  searchSongs: (query) => {
    const { songs } = get();
    if (!query.trim()) {
      set({ filteredSongs: songs, searchQuery: "" });
      return;
    }
    const results = searchSongs(query, songs);
    set({ filteredSongs: results, searchQuery: query });
  },

  filterByArtist: (artist) => {
    const { songs } = get();
    const results = filterSongsByArtist(artist, songs);
    set({ filteredSongs: results });
  },

  filterByAlbum: (album) => {
    const { songs } = get();
    const results = filterSongsByAlbum(album, songs);
    set({ filteredSongs: results });
  },

  clearFilters: () => {
    const { songs } = get();
    set({ filteredSongs: songs, searchQuery: "" });
  },

  importSongs: (newSongs) =>
    set((state) => {
      const importsContainRealSongs = hasRealSongs(newSongs);
      const existingSongs = importsContainRealSongs ? withoutDemoSongs(state.songs) : state.songs;
      const merged = [...existingSongs, ...newSongs];
      const unique = merged.filter(
        (song, index, self) => index === self.findIndex((s) => s.id === song.id)
      );
      return {
        songs: unique,
        filteredSongs: unique,
      };
    }),

  exportSongs: () => get().songs,

  selectSong: (songId) =>
    set((state) => {
      const newSet = new Set(state.selectedSongIds);
      if (newSet.has(songId)) {
        newSet.delete(songId);
      } else {
        newSet.add(songId);
      }
      return { selectedSongIds: newSet };
    }),

  selectAllSongs: () =>
    set((state) => ({
      selectedSongIds: new Set(state.songs.map((s) => s.id)),
    })),

  deselectAllSongs: () => set({ selectedSongIds: new Set<string>() }),

  areAllSongsSelected: () => {
    const { songs, selectedSongIds } = get();
    return songs.length > 0 && selectedSongIds.size === songs.length;
  },

  getSelectedSongs: () => {
    const { songs, selectedSongIds } = get();
    return songs.filter((s) => selectedSongIds.has(s.id));
  },

  removeSelectedSongs: () =>
    set((state) => {
      const idsToRemove = state.selectedSongIds;
      const newSongs = state.songs.filter((s) => !idsToRemove.has(s.id));
      idsToRemove.forEach((id) => {
        deleteCoverFromCache(id).catch(console.error);
      });
      return {
        songs: newSongs,
        filteredSongs: newSongs,
        selectedSongIds: new Set<string>(),
      };
    }),
}));

// 没读出来之前曲库是空的，那时不能存，会把收进来的冲掉
usePlaylistStore.subscribe(({ songs, libraryLoadStatus }, before) => {
  if (songs !== before.songs && libraryLoadStatus === "ready") followLibrary(songs);
});

/** 从备份恢复后，把收进来的歌重新读一遍 */
export function reloadKeptSongs(): void {
  const { songs, libraryLoadStatus } = usePlaylistStore.getState();
  if (libraryLoadStatus !== "ready") return;
  const next = withKeptSongs(songs.filter(isLocalSong));
  if (next.length > 0) usePlaylistStore.setState({ songs: next, filteredSongs: next });
}

function isDemoSong(song: Song) {
  return song.source === "demo";
}

function withoutDemoSongs(songs: Song[]) {
  return songs.filter((song) => !isDemoSong(song));
}

function hasRealSongs(songs: Song[]) {
  return songs.some((song) => !isDemoSong(song));
}
