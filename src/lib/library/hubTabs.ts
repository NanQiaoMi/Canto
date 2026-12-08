export type CanonicalLibraryTab = "local" | "songs" | "playlists" | "cloud" | "health_storage";

export type SongsSubView = "library" | "online";
export type StorageSubView = "overview" | "downloads" | "health";

export const LIBRARY_HUB_TAB_DEFS: readonly { id: CanonicalLibraryTab; label: string }[] = [
  { id: "local", label: "导入" },
  { id: "songs", label: "歌曲" },
  { id: "playlists", label: "歌单" },
  { id: "cloud", label: "云端" },
  { id: "health_storage", label: "存储" },
];

export function resolveLibraryHubTab(raw: string | undefined): {
  tab: CanonicalLibraryTab;
  songsSubView?: SongsSubView;
  storageSubView?: StorageSubView;
} {
  switch (raw) {
    case "local":
      return { tab: "local" };
    case "songs":
      return { tab: "songs", songsSubView: "library" };
    case "lx_search":
      return { tab: "songs", songsSubView: "online" };
    case "playlists":
      return { tab: "playlists" };
    case "cloud":
      return { tab: "cloud" };
    case "health_storage":
      return { tab: "health_storage", storageSubView: "health" };
    case "downloads":
      return { tab: "health_storage", storageSubView: "downloads" };
    case "dashboard":
    default:
      return { tab: "health_storage", storageSubView: "overview" };
  }
}
