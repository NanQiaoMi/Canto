"use client";

import React, { useCallback, useEffect, useState } from "react";
import { usePanelStore } from "@/store/panelStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { useStorageAnalyticsStore, formatStorageBytes } from "@/store/useStorageAnalyticsStore";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { useUserAccountStore } from "@/store/userAccountStore";
import { toast } from "@/store/actions/uiActions";

import {
  LIBRARY_HUB_TAB_DEFS,
  resolveLibraryHubTab,
  type CanonicalLibraryTab,
  type SongsSubView,
  type StorageSubView,
} from "@/lib/library/hubTabs";
import { whenScreenSettled } from "@/lib/theme/screenChange";
import { DataDashboardTab } from "./hub/DataDashboardTab";
import { StorageSection } from "./hub/StorageSection";
import { PageShown } from "@/hooks/useGradualCount";
import { LibrarySongsTab } from "./hub/LibrarySongsTab";
import { AutoSavedSongs } from "./hub/AutoSavedSongs";
import { CloudAssetsTab } from "./hub/CloudAssetsTab";
import { OfflineDownloadsTab } from "./hub/OfflineDownloadsTab";
import { hasLibraryLayer } from "@/lib/library/layers";
import { PlaylistHubTab } from "./hub/PlaylistHubTab";
import { SavedOnlineSongs } from "./hub/SavedOnlineSongs";
import { SavedMixPlaylistsSection } from "./hub/SavedMixPlaylistsSection";
import { HealthStorageTab } from "./hub/HealthStorageTab";
import { TextTabs } from "./hub/TextTabs";
import { LocalMusicManager } from "./LocalMusicManager";
import styles from "./LibraryHub.module.css";

import { useDataManagerStore, HubTabKey } from "@/store/useDataManagerStore";

export type { HubTabKey };

interface UnifiedDataManagerHubProps {
  initialTab?: HubTabKey;
  isStandalonePage?: boolean;
  isOpen?: boolean;
  onClose?: () => void;
}

const TAB_TITLES: Record<CanonicalLibraryTab, string> = {
  local: "导入音乐",
  songs: "歌曲",
  playlists: "歌单",
  cloud: "云端",
  health_storage: "存储",
};

const hasFiles = (event: React.DragEvent) => event.dataTransfer.types.includes("Files");

export const UnifiedDataManagerHub: React.FC<UnifiedDataManagerHubProps> = ({
  initialTab = "songs",
  isStandalonePage = false,
  isOpen = true,
  onClose,
}) => {
  const setCurrentView = useUiShellStore((state) => state.setCurrentView);
  const closePanel = usePanelStore((state) => state.closePanel);
  const openPanel = usePanelStore((state) => state.openPanel);
  const anyPanelOpen = usePanelStore((state) => Object.values(state.panels).some(Boolean));
  const storageDetails = useStorageAnalyticsStore((state) => state.storageDetails);
  const refreshAnalytics = useStorageAnalyticsStore((state) => state.refreshAnalytics);
  const activeCount = useOfflineDownloadStore((state) => state.activeCount);
  const totalSpeedFormatted = useOfflineDownloadStore((state) => state.totalSpeedFormatted);
  const songs = usePlaylistStore(selectSongs);
  const activeHubTab = useDataManagerStore((state) => state.activeHubTab);
  const setActiveHubTab = useDataManagerStore((state) => state.setActiveHubTab);

  const isAnyLoggedIn = useUserAccountStore(
    (state) => state.neteaseUser.loggedIn || state.qqUser.loggedIn
  );

  const resolved = resolveLibraryHubTab(activeHubTab || initialTab);
  const activeTab = resolved.tab;
  const [lastSongsSubView, setLastSongsSubView] = useState<SongsSubView>(
    () => resolved.songsSubView ?? "library"
  );
  const [lastStorageSubView, setLastStorageSubView] = useState<StorageSubView>(
    () => resolved.storageSubView ?? "overview"
  );
  const songsSubView = resolved.songsSubView ?? lastSongsSubView;
  const storageSubView = resolved.storageSubView ?? lastStorageSubView;

  const [dragging, setDragging] = useState(false);
  // 拖到页面任何地方的文件：转到「导入」页处理
  const [droppedFiles, setDroppedFiles] = useState<File[] | null>(null);
  const clearDroppedFiles = useCallback(() => setDroppedFiles(null), []);

  const [visitedTabs, setVisitedTabs] = useState<Set<CanonicalLibraryTab>>(new Set([activeTab]));
  const shouldRenderTab = (tab: CanonicalLibraryTab) => visitedTabs.has(tab) || activeTab === tab;

  const persistSongsSubView = (view: SongsSubView) => {
    setLastSongsSubView(view);
    setActiveHubTab(view === "online" ? "lx_search" : "songs");
  };

  const persistStorageSubView = (view: StorageSubView) => {
    setLastStorageSubView(view);
    setActiveHubTab(
      view === "overview" ? "dashboard" : view === "downloads" ? "downloads" : "health_storage"
    );
  };

  const handleSelectTab = (tab: HubTabKey | CanonicalLibraryTab) => {
    const next = resolveLibraryHubTab(tab);
    const currentSongsSubView = resolved.songsSubView ?? lastSongsSubView;
    const currentStorageSubView = resolved.storageSubView ?? lastStorageSubView;
    const targetSongsSubView =
      tab === "songs" ? currentSongsSubView : (next.songsSubView ?? currentSongsSubView);
    const targetStorageSubView =
      tab === "health_storage"
        ? currentStorageSubView
        : (next.storageSubView ?? currentStorageSubView);

    if (targetSongsSubView !== lastSongsSubView) {
      setLastSongsSubView(targetSongsSubView);
    }
    if (targetStorageSubView !== lastStorageSubView) {
      setLastStorageSubView(targetStorageSubView);
    }

    if (tab === "songs") {
      setActiveHubTab(targetSongsSubView === "online" ? "lx_search" : "songs");
    } else if (tab === "health_storage") {
      setActiveHubTab(
        targetStorageSubView === "overview"
          ? "dashboard"
          : targetStorageSubView === "downloads"
            ? "downloads"
            : "health_storage"
      );
    } else {
      setActiveHubTab(tab as HubTabKey);
    }

    setVisitedTabs((prev) => {
      if (prev.has(activeTab) && prev.has(next.tab)) return prev;
      const updated = new Set(prev);
      updated.add(activeTab);
      updated.add(next.tab);
      return updated;
    });
  };

  useEffect(() => {
    if (!isOpen) return;
    // 算占用要读一遍曲库，等换页动画放完再读
    let isStale = false;
    void whenScreenSettled().then(() => {
      if (!isStale) void refreshAnalytics();
    });
    return () => {
      isStale = true;
    };
  }, [isOpen, songs.length, refreshAnalytics]);

  // Keyboard shortcut ESC to exit
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // 曲库页上还开着别的面板（队列、唱片架……）时，这次 Esc 只关那个面板
        // 曲库自己的弹层（歌单详情、编辑歌曲、新建歌单）开着时也一样
        if (hasLibraryLayer()) return;
        if (isStandalonePage && anyPanelOpen) return;
        if (onClose) onClose();
        else if (isStandalonePage) setCurrentView("home");
        else closePanel("dataManager");
      }
    };
    // 捕获阶段先判断：等弹层自己关掉之后再看，就分不清刚才开着什么了
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen, onClose, isStandalonePage, anyPanelOpen, setCurrentView, closePanel]);

  if (!isOpen) return null;

  const badges: Partial<Record<CanonicalLibraryTab, string>> = {
    songs: String(songs.length),
    cloud: isAnyLoggedIn ? undefined : "未登录",
    health_storage: activeCount > 0 ? String(activeCount) : undefined,
  };

  const handleClose = () => {
    if (onClose) onClose();
    else if (isStandalonePage) setCurrentView("home");
    else closePanel("dataManager");
  };

  const handleDrop = (event: React.DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setDragging(false);
    if (droppedFiles) {
      toast.info("上一批还没导完，等一下再拖");
      return;
    }
    setDroppedFiles(Array.from(event.dataTransfer.files));
    handleSelectTab("local");
  };

  return (
    <div
      className={`paper ${styles.hub}`}
      data-panel={isStandalonePage ? undefined : ""}
      onDragOver={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={handleDrop}
    >
      <nav aria-label="曲库分区" className={styles.side}>
        {!isStandalonePage && (
          <button
            type="button"
            aria-label="关闭曲库"
            onClick={handleClose}
            className={styles.entry}
          >
            <span className="word-line">关闭</span>
          </button>
        )}
        {LIBRARY_HUB_TAB_DEFS.filter((tab) => tab.id !== "local").map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-current={activeTab === tab.id ? "page" : undefined}
            onClick={() => handleSelectTab(tab.id)}
            className={styles.entry}
          >
            <span className="word-line">{tab.label}</span>
            {badges[tab.id] && <span className={styles.count}>{badges[tab.id]}</span>}
          </button>
        ))}
        <button type="button" onClick={() => openPanel("shelf3D")} className={styles.entry}>
          <span className="word-line">唱片架</span>
        </button>
        <button
          type="button"
          aria-current={activeTab === "local" ? "page" : undefined}
          onClick={() => handleSelectTab("local")}
          className={styles.import}
        >
          导入音乐
        </button>
        <p className={styles.usage}>
          已用 {formatStorageBytes(storageDetails.totalUsageBytes)}
          {activeCount > 0 && (
            <>
              <br />
              正在下载 {totalSpeedFormatted}
            </>
          )}
        </p>
      </nav>

      <main aria-label="曲库工作区" className={`custom-scrollbar ${styles.main}`}>
        <h1 className={styles.title}>{TAB_TITLES[activeTab]}</h1>
        {shouldRenderTab("local") && (
          <PageShown.Provider value={activeTab === "local"}>
            <div data-tab="local" hidden={activeTab !== "local"}>
              <StorageSection place="import">
                <LocalMusicManager droppedFiles={droppedFiles} onDropHandled={clearDroppedFiles} />
              </StorageSection>
            </div>
          </PageShown.Provider>
        )}

        {shouldRenderTab("songs") && (
          <PageShown.Provider value={activeTab === "songs"}>
            <div data-tab="songs" hidden={activeTab !== "songs"}>
              <StorageSection place="songs">
                <LibrarySongsTab
                  subView={songsSubView}
                  onChangeSubView={persistSongsSubView}
                  onGoToImport={() => handleSelectTab("local")}
                />
              </StorageSection>
            </div>
          </PageShown.Provider>
        )}

        {shouldRenderTab("playlists") && (
          <PageShown.Provider value={activeTab === "playlists"}>
            <div data-tab="playlists" hidden={activeTab !== "playlists"} className="space-y-8">
              <PlaylistHubTab />
              <SavedMixPlaylistsSection />
            </div>
          </PageShown.Provider>
        )}

        {shouldRenderTab("cloud") && (
          <PageShown.Provider value={activeTab === "cloud"}>
            <div data-tab="cloud" hidden={activeTab !== "cloud"}>
              <CloudAssetsTab />
            </div>
          </PageShown.Provider>
        )}

        {shouldRenderTab("health_storage") && (
          <PageShown.Provider value={activeTab === "health_storage"}>
            <div
              data-tab="health_storage"
              hidden={activeTab !== "health_storage"}
              className="space-y-6"
            >
              <TextTabs
                label="存储分区"
                value={storageSubView}
                options={
                  [
                    ["overview", "总览"],
                    ["downloads", "离线"],
                    ["health", "整理"],
                  ] as const
                }
                onChange={persistStorageSubView}
              />

              {storageSubView === "overview" && (
                <DataDashboardTab
                  onNavigateTab={handleSelectTab}
                  onChangeSubView={persistStorageSubView}
                />
              )}
              {storageSubView === "downloads" && (
                <div>
                  <StorageSection place="offline">
                    <OfflineDownloadsTab />
                  </StorageSection>
                  <SavedOnlineSongs />
                  <AutoSavedSongs />
                </div>
              )}
              {storageSubView === "health" && <HealthStorageTab />}
            </div>
          </PageShown.Provider>
        )}
      </main>
      {dragging && <div className={styles.drop}>松开就导入</div>}
    </div>
  );
};
export default UnifiedDataManagerHub;
