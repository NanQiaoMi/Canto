"use client";

import React, { useState, useEffect } from "react";
import { usePanelStore } from "@/store/panelStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { useStorageAnalyticsStore, formatStorageBytes } from "@/store/useStorageAnalyticsStore";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { useUserAccountStore } from "@/store/userAccountStore";
import {
  Cloud,
  Download,
  FolderHeart,
  HardDriveDownload,
  ShieldCheck,
  Home,
  X,
  Music2,
  HardDrive,
} from "lucide-react";

import {
  LIBRARY_HUB_TAB_DEFS,
  resolveLibraryHubTab,
  type CanonicalLibraryTab,
  type SongsSubView,
  type StorageSubView,
} from "@/lib/library/hubTabs";
import { DataDashboardTab } from "./hub/DataDashboardTab";
import { LibrarySongsTab } from "./hub/LibrarySongsTab";
import { CloudAssetsTab } from "./hub/CloudAssetsTab";
import { OfflineDownloadsTab } from "./hub/OfflineDownloadsTab";
import { PlaylistHubTab } from "./hub/PlaylistHubTab";
import { SavedMixPlaylistsSection } from "./hub/SavedMixPlaylistsSection";
import { HealthStorageTab } from "./hub/HealthStorageTab";
import { LocalMusicManager } from "./LocalMusicManager";

import { useDataManagerStore, HubTabKey } from "@/store/useDataManagerStore";

export type { HubTabKey };

interface UnifiedDataManagerHubProps {
  initialTab?: HubTabKey;
  isStandalonePage?: boolean;
  isOpen?: boolean;
  onClose?: () => void;
}

const TAB_ICONS: Record<CanonicalLibraryTab, React.ComponentType<{ className?: string }>> = {
  local: HardDriveDownload,
  songs: Music2,
  playlists: FolderHeart,
  cloud: Cloud,
  health_storage: ShieldCheck,
};

const TAB_ACCENT_TEXT: Record<CanonicalLibraryTab, string> = {
  local: "text-amber-400",
  songs: "text-sky-400",
  playlists: "text-rose-400",
  cloud: "text-emerald-400",
  health_storage: "text-info",
};

export const UnifiedDataManagerHub: React.FC<UnifiedDataManagerHubProps> = ({
  initialTab = "songs",
  isStandalonePage = false,
  isOpen = true,
  onClose,
}) => {
  const setCurrentView = useUiShellStore((state) => state.setCurrentView);
  const closePanel = usePanelStore((state) => state.closePanel);
  const storageDetails = useStorageAnalyticsStore((state) => state.storageDetails);
  const usagePercent = useStorageAnalyticsStore((state) => state.usagePercent);
  const refreshAnalytics = useStorageAnalyticsStore((state) => state.refreshAnalytics);
  const activeCount = useOfflineDownloadStore((state) => state.activeCount);
  const totalSpeedFormatted = useOfflineDownloadStore((state) => state.totalSpeedFormatted);
  const _offlineRecords = useOfflineDownloadStore((state) => state.offlineRecords);
  const songs = usePlaylistStore(selectSongs);
  const activeHubTab = useDataManagerStore((state) => state.activeHubTab);
  const setActiveHubTab = useDataManagerStore((state) => state.setActiveHubTab);

  const isAnyLoggedIn = useUserAccountStore((state) =>
    Boolean(
      state.neteaseUser?.loggedIn ||
      state.qqUser?.loggedIn ||
      state.kugouUser?.loggedIn ||
      state.kuwoUser?.loggedIn ||
      state.qishuiUser?.loggedIn ||
      (state.neteaseCookie && state.neteaseCookie.trim().length > 5) ||
      (state.qqCookie && state.qqCookie.trim().length > 5) ||
      (state.kugouCookie && state.kugouCookie.trim().length > 5) ||
      (state.kuwoCookie && state.kuwoCookie.trim().length > 5) ||
      (state.qishuiCookie && state.qishuiCookie.trim().length > 5)
    )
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
    refreshAnalytics(songs);
  }, [isOpen, songs, refreshAnalytics]);

  // Keyboard shortcut ESC to exit
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (onClose) onClose();
        else if (isStandalonePage) setCurrentView("home");
        else closePanel("dataManager");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, isStandalonePage, setCurrentView, closePanel]);

  if (!isOpen) return null;

  const navTabs = LIBRARY_HUB_TAB_DEFS.map((def) => {
    let badge: string | null = null;
    if (def.id === "local") badge = `${storageDetails.localMusicCount}`;
    else if (def.id === "songs") badge = `${songs.length}`;
    else if (def.id === "cloud") badge = isAnyLoggedIn ? null : "未登录";
    else if (def.id === "health_storage") badge = activeCount > 0 ? `${activeCount}` : null;
    return {
      ...def,
      icon: TAB_ICONS[def.id],
      badge,
    };
  });

  const handleClose = () => {
    if (onClose) onClose();
    else if (isStandalonePage) setCurrentView("home");
    else closePanel("dataManager");
  };

  return (
    <div
      className={`w-full h-full min-h-screen min-w-0 bg-surface-base text-fg flex flex-col overflow-hidden font-sans select-none ${
        isStandalonePage ? "relative" : "fixed inset-0 z-50"
      }`}
    >
      {/* ── 顶部主导航栏 ── */}
      <header className="relative z-30 flex min-w-0 items-center justify-between gap-2 px-4 md:px-8 py-3 bg-surface-float/90 backdrop-blur-glass border-b border-line shadow-raise shrink-0">
        {/* 左侧：返回主页 & 标题 */}
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            onClick={handleClose}
            aria-label={isStandalonePage ? "返回主播放器" : "关闭曲库"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-control border border-line bg-surface-content text-fg-secondary hover:bg-white/[0.06] hover:text-fg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 cursor-pointer shrink-0"
            title="返回主播放器 (ESC)"
          >
            {isStandalonePage ? <Home className="w-4 h-4" /> : <X className="w-4 h-4" />}
          </button>

          <div className="min-w-0">
            <h2 className="text-subhead font-semibold text-fg tracking-tight leading-tight whitespace-nowrap truncate">
              曲库
            </h2>
            <p className="hidden min-[460px]:block text-caption text-fg-tertiary leading-none mt-0.5 truncate">
              导入 · 歌曲 · 歌单 · 云端 · 存储
            </p>
          </div>
        </div>

        {/* 中间：5 大分类 Tab */}
        <div
          role="tablist"
          aria-label="曲库分区"
          className="hidden min-[1400px]:flex items-center gap-1 p-1 rounded-card bg-surface-content border border-line-strong shadow-raise backdrop-blur-glass"
        >
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelectTab(tab.id)}
                className={`relative flex items-center gap-1.5 text-caption px-3.5 py-1.5 rounded-control transition-all cursor-pointer whitespace-nowrap select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                  isActive
                    ? "bg-white/[0.10] text-fg font-semibold shadow-raise"
                    : "text-fg-secondary font-medium hover:text-fg hover:bg-white/[0.04]"
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${isActive ? TAB_ACCENT_TEXT[tab.id] : "text-fg-tertiary"}`}
                />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`text-caption font-mono px-1.5 rounded-control ${
                      tab.badge === "未登录"
                        ? "bg-amber-500/12 text-warning border border-amber-400/25"
                        : isActive
                          ? "bg-sky-500/15 text-info border border-sky-400/25 font-medium"
                          : "bg-white/[0.06] text-fg-tertiary"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 -bottom-1 h-0.5 bg-emphasis"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* 右侧：实时微型状态指示器 */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-control bg-surface-content border border-line-strong shadow-raise backdrop-blur-glass text-caption font-mono">
            <HardDrive className="w-3.5 h-3.5 text-info" />
            <span className="text-fg-secondary">
              {formatStorageBytes(storageDetails.totalUsageBytes)}
            </span>
            <span className="text-fg-tertiary">/</span>
            <span className="text-fg-tertiary">{usagePercent.toFixed(0)}%</span>
          </div>

          {activeCount > 0 && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-control bg-emerald-500/12 border border-emerald-400/30 text-success shadow-raise text-caption font-mono">
              <Download className="w-3.5 h-3.5 text-success" />
              <span>{totalSpeedFormatted}</span>
            </div>
          )}
        </div>
      </header>

      {/* 二级分类 Tab：顶栏放不下时（<1400px）横向滚动接管 */}
      <div
        role="navigation"
        aria-label="曲库分区"
        className="flex min-w-0 min-[1400px]:hidden overflow-x-auto px-4 py-2 bg-surface-base border-b border-line gap-1.5 shrink-0 custom-scrollbar z-20"
      >
        {navTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => handleSelectTab(tab.id)}
              className={`relative flex items-center gap-1.5 text-caption px-3 py-1.5 rounded-control whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                isActive
                  ? "bg-surface-content text-fg font-semibold border border-line"
                  : "text-fg-secondary font-medium hover:text-fg hover:bg-white/[0.04] border border-transparent"
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 shrink-0 ${isActive ? TAB_ACCENT_TEXT[tab.id] : "text-fg-tertiary"}`}
              />
              <span>{tab.label}</span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2 -bottom-0.5 h-0.5 bg-emphasis"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* ── 核心工作区主视口 ── */}
      <main
        aria-label="曲库工作区"
        className={`relative z-10 flex-1 min-w-0 overflow-x-hidden overflow-y-auto p-4 md:p-6 w-full max-w-[1720px] mx-auto custom-scrollbar ${
          isStandalonePage ? "pb-32 md:pb-32" : "pb-4 md:pb-6"
        }`}
      >
        {shouldRenderTab("local") && (
          <div
            className={`w-full transition-opacity duration-150 transform-gpu ${
              activeTab === "local" ? "block opacity-100" : "hidden opacity-0 pointer-events-none"
            }`}
          >
            <LocalMusicManager />
          </div>
        )}

        {shouldRenderTab("songs") && (
          <div
            className={`w-full transition-opacity duration-150 transform-gpu ${
              activeTab === "songs" ? "block opacity-100" : "hidden opacity-0 pointer-events-none"
            }`}
          >
            <LibrarySongsTab
              subView={songsSubView}
              onChangeSubView={persistSongsSubView}
              onGoToImport={() => handleSelectTab("local")}
            />
          </div>
        )}

        {shouldRenderTab("playlists") && (
          <div
            className={`w-full space-y-6 transition-opacity duration-150 transform-gpu ${
              activeTab === "playlists"
                ? "block opacity-100"
                : "hidden opacity-0 pointer-events-none"
            }`}
          >
            <PlaylistHubTab />
            <SavedMixPlaylistsSection />
          </div>
        )}

        {shouldRenderTab("cloud") && (
          <div
            className={`w-full transition-opacity duration-150 transform-gpu ${
              activeTab === "cloud" ? "block opacity-100" : "hidden opacity-0 pointer-events-none"
            }`}
          >
            <CloudAssetsTab />
          </div>
        )}

        {shouldRenderTab("health_storage") && (
          <div
            className={`w-full space-y-4 transition-opacity duration-150 transform-gpu ${
              activeTab === "health_storage"
                ? "block opacity-100"
                : "hidden opacity-0 pointer-events-none"
            }`}
          >
            <div className="inline-flex items-center gap-1 rounded-card border border-line-strong bg-surface-content p-1 shadow-raise backdrop-blur-glass">
              {(
                [
                  ["overview", "总览"],
                  ["downloads", "离线下载"],
                  ["health", "存储体检"],
                ] as const
              ).map(([view, label]) => (
                <button
                  key={view}
                  type="button"
                  onClick={() => persistStorageSubView(view)}
                  className={`rounded-control px-3 py-1.5 text-caption font-medium transition-all ${
                    storageSubView === view
                      ? "bg-emphasis text-emphasis-contrast shadow-glow"
                      : "text-fg-secondary hover:text-fg"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {storageSubView === "overview" && (
              <DataDashboardTab onNavigateTab={(tab) => handleSelectTab(tab as HubTabKey)} />
            )}
            {storageSubView === "downloads" && <OfflineDownloadsTab />}
            {storageSubView === "health" && <HealthStorageTab />}
          </div>
        )}
      </main>
    </div>
  );
};
export default UnifiedDataManagerHub;
