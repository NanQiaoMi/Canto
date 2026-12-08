import { describe, expect, it } from "vitest";
import { LIBRARY_HUB_TAB_DEFS, resolveLibraryHubTab } from "./hubTabs";

describe("hubTabs", () => {
  it("defines the canonical 5 tabs in order", () => {
    expect(LIBRARY_HUB_TAB_DEFS).toEqual([
      { id: "local", label: "导入" },
      { id: "songs", label: "歌曲" },
      { id: "playlists", label: "歌单" },
      { id: "cloud", label: "云端" },
      { id: "health_storage", label: "存储" },
    ]);
  });

  it("maps canonical and legacy HubTabKey values onto the 5 unified tabs", () => {
    expect(resolveLibraryHubTab("local")).toEqual({ tab: "local" });
    expect(resolveLibraryHubTab("songs")).toEqual({ tab: "songs", songsSubView: "library" });
    expect(resolveLibraryHubTab("lx_search")).toEqual({ tab: "songs", songsSubView: "online" });
    expect(resolveLibraryHubTab("playlists")).toEqual({ tab: "playlists" });
    expect(resolveLibraryHubTab("cloud")).toEqual({ tab: "cloud" });
    expect(resolveLibraryHubTab("dashboard")).toEqual({
      tab: "health_storage",
      storageSubView: "overview",
    });
    expect(resolveLibraryHubTab("downloads")).toEqual({
      tab: "health_storage",
      storageSubView: "downloads",
    });
    expect(resolveLibraryHubTab("health_storage")).toEqual({
      tab: "health_storage",
      storageSubView: "health",
    });
    expect(resolveLibraryHubTab(undefined)).toEqual({
      tab: "health_storage",
      storageSubView: "overview",
    });
  });
});
