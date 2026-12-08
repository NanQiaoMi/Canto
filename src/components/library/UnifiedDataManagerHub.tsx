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
      className={`w-full h-full min-h-screen min-w-0 bg-[#07080c] text-white flex flex-col overflow-hidden font-sans select-none ${
        isStandalonePage ? "relative" : "fixed inset-0 z-50"
      }`}
    >
      {/* ── 顶部主导航栏 ── */}
      <header className="relative z-30 flex min-w-0 items-center justify-between gap-2 px-4 md:px-8 py-3.5 bg-[#090a0f]/80 border-b border-white/[0.08] backdrop-blur-[40px] shadow-[0_4px_30px_rgba(0,0,0,0.4)] shrink-0">
        {/* 左侧：返回主页 & 标题 */}
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-2xl bg-white/[0.06] hover:bg-white/[0.14] text-white/80 hover:text-white border border-white/[0.10] transition-all active:scale-90 cursor-pointer shadow-sm"
            title="返回主播放器 (ESC)"
          >
            {isStandalonePage ? <Home className="w-4 h-4" /> : <X className="w-4 h-4" />}
          </button>

          <div className="flex min-w-0 items-center gap-2">
            <div className="w-8 h-8 rounded-2xl bg-white/[0.08] border border-white/[0.15] flex items-center justify-center text-white/90 shadow-sm shrink-0">
              <Music2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white tracking-tight flex min-w-0 items-center gap-1.5 leading-tight whitespace-nowrap">
                <span className="min-w-0 truncate">曲库</span>
              </h2>
              <p className="hidden min-[460px]:block text-caption text-fg-tertiary leading-none mt-0.5 truncate">
                导入 · 歌曲 · 歌单 · 云端 · 存储
              </p>
            </div>
          </div>
        </div>

        {/* 中间：5 大分类 Tab Pills */}
        <div className="hidden min-[1400px]:flex items-center gap-1 p-1 rounded-2xl bg-black/40 border border-white/[0.08] shadow-inner backdrop-blur-md">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`relative flex items-center gap-1.5 text-xs font-semibold px-3.5 py-1.5 rounded-xl transition-all duration-150 cursor-pointer whitespace-nowrap select-none active:scale-95 ${
                  isActive
                    ? "bg-white/[0.14] text-white font-bold border border-white/[0.20] shadow-[0_4px_16px_rgba(255,255,255,0.08),inset_0_1px_1px_rgba(255,255,255,0.25)] backdrop-blur-md"
                    : "text-white/55 hover:text-white hover:bg-white/[0.06] border border-transparent"
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 transition-colors ${isActive ? "text-white scale-105" : "text-white/60"}`}
                />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`text-caption font-mono px-1.5 rounded-full border font-medium transition-all ${
                      isActive
                        ? "bg-white text-black border-white"
                        : "bg-white/[0.08] text-white/70 border-white/[0.15]"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* 右侧：实时微型状态指示器 */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] text-xs font-mono">
            <HardDrive className="w-3.5 h-3.5 text-white/60" />
            <span className="text-white/80">
              {formatStorageBytes(storageDetails.totalUsageBytes)}
            </span>
            <span className="text-white/30">/</span>
            <span className="text-white/50">{usagePercent.toFixed(0)}%</span>
          </div>

          {activeCount > 0 && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-white/[0.10] border border-white/[0.15] text-white text-xs font-mono animate-pulse shadow-sm">
              <Download className="w-3.5 h-3.5" />
              <span>{totalSpeedFormatted}</span>
            </div>
          )}
        </div>
      </header>

      {/* 二级分类 Tab：顶栏 Pill 放不下时（<1400px）横向滚动接管 */}
      <div
        role="navigation"
        aria-label="曲库分区"
        className="flex min-w-0 min-[1400px]:hidden overflow-x-auto px-4 py-2 bg-black/40 border-b border-white/[0.08] gap-1.5 shrink-0 custom-scrollbar z-20"
      >
        {navTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectTab(tab.id)}
              className={`relative flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl whitespace-nowrap cursor-pointer transition-all duration-150 active:scale-95 ${
                isActive
                  ? "bg-white/[0.15] text-white font-bold border border-white/[0.20] shadow-sm"
                  : "bg-white/[0.04] text-white/60 hover:text-white"
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? "text-white" : ""}`} />
              <span>{tab.label}</span>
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
            <div className="inline-flex items-center gap-1 rounded-card border border-line bg-surface-content p-1">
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
                  className={`rounded-control px-3 py-1.5 text-caption font-medium transition-colors ${
                    storageSubView === view
                      ? "bg-emphasis text-emphasis-contrast"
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
