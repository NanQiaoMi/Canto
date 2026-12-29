"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import {
  Search,
  X,
  Play,
  Download,
  ListPlus,
  Copy,
  Sparkles,
  CheckSquare,
  Music2,
  FolderHeart,
  RefreshCw,
  Flame,
  SlidersHorizontal,
  Lock,
  KeyRound,
} from "lucide-react";
import { DrawnRing } from "@/components/paper/Waiting";
import { useSlow } from "@/hooks/useSlow";
import type { Song } from "@/types/song";
import { useAudioStore } from "@/store/audioStore";
import { useQueueStore } from "@/store/queueStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectAddSong, selectImportSongs } from "@/store/selectors/playlistSelectors";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import { usePanelStore } from "@/store/panelStore";
import { useUserAccountStore, PlatformType } from "@/store/userAccountStore";
import { multiSourceResolver } from "@/services/MultiSourceResolver";
import { LXRunner } from "@/lib/sources/lxRunner";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { useCoverTravel } from "@/hooks/useCoverTravel";
import { PlaylistDetailDrawer, DrawerPlaylistInfo } from "./PlaylistDetailDrawer";
import type { OnlinePlaylistResult } from "@/app/api/playlist/search/route";
import {
  extractProviderStatusesFromError,
  mergeAndDeduplicateSongs,
  type SearchProviderStatus,
} from "@/lib/search/onlineSearch";
import { SearchProviderStatusBar, SearchResultsList } from "@/components/search/SearchResultsList";
import { EmptyArt } from "@/components/paper/EmptyArt";

import {
  useDataManagerStore,
  SearchSourceTab,
  SearchMode,
  SortField,
  QualityFilter,
} from "@/store/useDataManagerStore";

const SOURCE_TABS: {
  id: SearchSourceTab;
  label: string;
  symbol: string;
  dotColor: string;
  activeBorder: string;
  badgeStyle: string;
}[] = [
  {
    id: "all",
    label: "全网聚合",
    symbol: "✦",
    dotColor: "bg-ink",
    activeBorder: "border-line-strong",
    badgeStyle: "bg-ink/[0.07] text-fg border-line",
  },
  {
    id: "kuwo",
    label: "酷我音乐",
    symbol: "◈",
    dotColor: "bg-success",
    activeBorder: "border-line-strong",
    badgeStyle: "bg-ink/[0.07] text-fg border-line",
  },
  {
    id: "kugou",
    label: "酷狗音乐",
    symbol: "◆",
    dotColor: "bg-info",
    activeBorder: "border-line-strong",
    badgeStyle: "bg-ink/[0.07] text-fg border-line",
  },
  {
    id: "qq",
    label: "QQ 音乐",
    symbol: "✧",
    dotColor: "bg-success",
    activeBorder: "border-line-strong",
    badgeStyle: "bg-ink/[0.07] text-fg border-line",
  },
  {
    id: "netease",
    label: "网易云",
    symbol: "●",
    dotColor: "bg-danger",
    activeBorder: "border-line-strong",
    badgeStyle: "bg-ink/[0.07] text-fg border-line",
  },
  {
    id: "migu",
    label: "咪咕音乐",
    symbol: "◉",
    dotColor: "bg-warning",
    activeBorder: "border-line-strong",
    badgeStyle: "bg-ink/[0.07] text-fg border-line",
  },
  {
    id: "lx_custom",
    label: "落雪母带",
    symbol: "◎",
    dotColor: "bg-info",
    activeBorder: "border-line-strong",
    badgeStyle: "bg-ink/[0.07] text-fg border-line",
  },
];

const HOT_SEARCH_TAGS = [
  "周杰伦",
  "邓紫棋",
  "陈奕迅",
  "林俊杰",
  "Taylor Swift",
  "七里香",
  "晴天",
  "海阔天空",
  "起风了",
  "华语经典",
  "ACG 纯音",
];

const searchMemoryCache = new Map<string, Song[]>();

export const LxMusicSearchTab: React.FC = () => {
  const keyword = useDataManagerStore((state) => state.keyword);
  const setKeyword = useDataManagerStore((state) => state.setKeyword);
  const activeTab = useDataManagerStore((state) => state.activeSourceTab);
  const setActiveTab = useDataManagerStore((state) => state.setActiveSourceTab);
  const searchMode = useDataManagerStore((state) => state.searchMode);
  const setSearchMode = useDataManagerStore((state) => state.setSearchMode);
  const qualityFilter = useDataManagerStore((state) => state.qualityFilter);
  const setQualityFilter = useDataManagerStore((state) => state.setQualityFilter);
  const songResults = useDataManagerStore((state) => state.songResults);
  const setSongResults = useDataManagerStore((state) => state.setSongResults);
  const playlistResults = useDataManagerStore((state) => state.playlistResults);
  const setPlaylistResults = useDataManagerStore((state) => state.setPlaylistResults);
  const sortField = useDataManagerStore((state) => state.sortField);
  const setSortField = useDataManagerStore((state) => state.setSortField);
  const sortOrder = useDataManagerStore((state) => state.sortOrder);
  const setSortOrder = useDataManagerStore((state) => state.setSortOrder);
  const selectedScriptId = useDataManagerStore((state) => state.selectedScriptId);
  const setSelectedScriptId = useDataManagerStore((state) => state.setSelectedScriptId);

  const [isSearching, setIsSearching] = useState(false);
  const isSlow = useSlow(isSearching);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [providerStatuses, setProviderStatuses] = useState<SearchProviderStatus[]>([]);
  const searchRequestSequence = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const invalidatePendingSearch = useCallback(() => {
    searchRequestSequence.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsSearching(false);
  }, []);

  useEffect(() => {
    return () => {
      searchRequestSequence.current += 1;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, []);

  const updateKeyword = useCallback(
    (nextKeyword: string) => {
      invalidatePendingSearch();
      setSearchError(null);
      setKeyword(nextKeyword);
    },
    [invalidatePendingSearch, setKeyword]
  );

  // 表格多选
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // 歌单详情抽屉
  const [selectedPlaylist, setSelectedPlaylist] = useState<DrawerPlaylistInfo | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const coverTravel = useCoverTravel();

  // 右键上下文菜单
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    song: Song | null;
  } | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const _playSong = useAudioStore((state) => state.playSong);
  const playQueue = useAudioStore((state) => state.playQueue);
  const addToQueue = useQueueStore((state) => state.addToQueue);
  const insertNext = useQueueStore((state) => state.insertNext);
  const addBatchDownloads = useOfflineDownloadStore((state) => state.addBatchDownloads);
  const isSongOffline = useOfflineDownloadStore((state) => state.isSongOffline);
  // 未接线的歌单写入口，_ 前缀标记保留（AGENTS.md：优先标记而非删除）；
  // 改用动作 selector，动作引用稳定，不再整店订阅。
  const _addSong = usePlaylistStore(selectAddSong);
  const _importSongs = usePlaylistStore(selectImportSongs);
  const lxScripts = useSourceConfigStore((state) => state.lxScripts);
  const openManagementModal = useSourceConfigStore((state) => state.openManagementModal);
  const resolutionMode = useSourceConfigStore((state) => state.resolutionMode);
  const setResolutionMode = useSourceConfigStore((state) => state.setResolutionMode);

  const neteaseUser = useUserAccountStore((state) => state.neteaseUser);
  const qqUser = useUserAccountStore((state) => state.qqUser);
  const kugouUser = useUserAccountStore((state) => state.kugouUser);
  const kuwoUser = useUserAccountStore((state) => state.kuwoUser);
  const qishuiUser = useUserAccountStore((state) => state.qishuiUser);
  const neteaseCookie = useUserAccountStore((state) => state.neteaseCookie);
  const qqCookie = useUserAccountStore((state) => state.qqCookie);
  const kugouCookie = useUserAccountStore((state) => state.kugouCookie);
  const kuwoCookie = useUserAccountStore((state) => state.kuwoCookie);
  const qishuiCookie = useUserAccountStore((state) => state.qishuiCookie);
  const getPlatformCookie = useUserAccountStore((state) => state.getPlatformCookie);
  const setActivePlatform = useUserAccountStore((state) => state.setActivePlatform);
  const openPanel = usePanelStore((state) => state.openPanel);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  }, []);

  const isPlatformAuth = useCallback(
    (platform: string): boolean => {
      const p = platform.toLowerCase();
      if (p === "netease" || p === "wy")
        return Boolean(neteaseUser?.loggedIn || (neteaseCookie && neteaseCookie.trim().length > 5));
      if (p === "qq") return Boolean(qqUser?.loggedIn || (qqCookie && qqCookie.trim().length > 5));
      if (p === "kugou" || p === "kg")
        return Boolean(kugouUser?.loggedIn || (kugouCookie && kugouCookie.trim().length > 5));
      if (p === "kuwo" || p === "kw")
        return Boolean(kuwoUser?.loggedIn || (kuwoCookie && kuwoCookie.trim().length > 5));
      if (p === "qishui")
        return Boolean(qishuiUser?.loggedIn || (qishuiCookie && qishuiCookie.trim().length > 5));
      if (p === "migu" || p === "mg") return false;
      return false;
    },
    [
      neteaseUser,
      qqUser,
      kugouUser,
      kuwoUser,
      qishuiUser,
      neteaseCookie,
      qqCookie,
      kugouCookie,
      kuwoCookie,
      qishuiCookie,
    ]
  );

  const hasAnyAuth = useMemo(() => {
    return (
      isPlatformAuth("netease") ||
      isPlatformAuth("qq") ||
      isPlatformAuth("kugou") ||
      isPlatformAuth("kuwo") ||
      isPlatformAuth("qishui")
    );
  }, [isPlatformAuth]);

  const hasLxScript = useMemo(() => {
    return lxScripts.some((s) => s.enabled);
  }, [lxScripts]);

  const isTabUsable = useCallback(
    (tab: SearchSourceTab): boolean => {
      if (tab === "all") return hasAnyAuth || hasLxScript;
      if (tab === "lx_custom") return hasLxScript;
      return isPlatformAuth(tab);
    },
    [hasAnyAuth, hasLxScript, isPlatformAuth]
  );

  const isCurrentTabLocked = !isTabUsable(activeTab);

  // 执行搜索
  const handleSearch = useCallback(
    async (
      queryText?: string,
      targetTab = activeTab,
      targetMode = searchMode,
      options?: { forceRefresh?: boolean }
    ) => {
      const requestSequence = ++searchRequestSequence.current;
      const isCurrentRequest = () => searchRequestSequence.current === requestSequence;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const q = (queryText !== undefined ? queryText : keyword).trim();
      setSearchError(null);
      setProviderStatuses([]);
      if (!q) {
        setIsSearching(false);
        return;
      }

      if (!isTabUsable(targetTab)) {
        setSongResults([]);
        setPlaylistResults([]);
        setIsSearching(false);
        return;
      }

      const cacheKey = `${targetMode}-${targetTab}-${q}`.toLowerCase();
      if (!options?.forceRefresh && targetMode === "songs" && searchMemoryCache.has(cacheKey)) {
        setSongResults(searchMemoryCache.get(cacheKey)!);
        setSelectedIds(new Set());
        setIsSearching(false);
        return;
      }

      setIsSearching(true);
      setSelectedIds(new Set());

      try {
        if (targetMode === "songs") {
          if (targetTab === "all") {
            const seg = await multiSourceResolver.searchOnlineMusicSegmented(q, {
              signal: controller.signal,
              forceRefresh: options?.forceRefresh,
            });
            if (!isCurrentRequest()) return;
            const deduped = mergeAndDeduplicateSongs([], seg.all);
            setSongResults(deduped);
            searchMemoryCache.set(cacheKey, deduped);
            if (Array.isArray(seg.providerStatuses)) {
              setProviderStatuses(seg.providerStatuses);
            }
          } else if (targetTab === "lx_custom") {
            const activeScripts = lxScripts;
            const activeScript = activeScripts.find(
              (s) => s.id === selectedScriptId && s.enabled
            ) ||
              activeScripts.find((s) => s.enabled) || {
                id: "aggregate_special_v9",
                name: "全豆要[聚合音源] 9.3特供版",
                author: "全豆要",
                version: "9.3.0",
                description: "",
                scriptUrl: "/api/sources/builtin?id=aggregate_special_v9",
                enabled: true,
                lastUpdated: Date.now(),
                supportedActions: ["search" as const],
              };
            const list = await LXRunner.search(activeScript, q, 1, 100);
            if (!isCurrentRequest()) return;
            setSongResults(list);
            searchMemoryCache.set(cacheKey, list);
          } else {
            const base = typeof window !== "undefined" ? window.location.origin : "";
            const epMap: Record<string, string> = {
              kuwo: `${base}/api/kuwo/search?keywords=${encodeURIComponent(q)}&limit=100`,
              kugou: `${base}/api/kugou/search?keywords=${encodeURIComponent(q)}&limit=100`,
              qq: `${base}/api/qq/search?keywords=${encodeURIComponent(q)}&limit=100`,
              netease: `${base}/api/search?keywords=${encodeURIComponent(q)}&limit=100`,
              migu: `${base}/api/search?keywords=${encodeURIComponent(q)}&limit=100`,
            };
            const targetUrl =
              epMap[targetTab] || `${base}/api/search?keywords=${encodeURIComponent(q)}&limit=100`;
            const cookie = getPlatformCookie(targetTab);
            const headers: HeadersInit = cookie ? { [`x-${targetTab}-cookie`]: cookie } : {};
            const res = await fetch(targetUrl, { headers, signal: controller.signal });
            if (!res.ok) throw new Error(`Song search failed: ${res.status}`);
            const data = await res.json();
            if (!isCurrentRequest()) return;
            const songs = Array.isArray(data.songs) ? data.songs : [];
            setSongResults(songs);
            searchMemoryCache.set(cacheKey, songs);
          }
        } else {
          // 歌单搜索
          const headers: HeadersInit = {};
          const netCookie = getPlatformCookie("netease");
          if (netCookie) headers["x-netease-cookie"] = netCookie;
          const qqC = getPlatformCookie("qq");
          if (qqC) headers["x-qq-cookie"] = qqC;

          const res = await fetch(
            `/api/playlist/search?keywords=${encodeURIComponent(q)}&limit=60&source=${targetTab === "all" ? "all" : targetTab}`,
            { headers, signal: controller.signal }
          );
          if (!res.ok) throw new Error(`Playlist search failed: ${res.status}`);
          const data = await res.json();
          if (!isCurrentRequest()) return;
          setPlaylistResults(Array.isArray(data.playlists) ? data.playlists : []);
        }
      } catch (e) {
        if ((e as Error)?.name === "AbortError" || !isCurrentRequest()) return;
        console.warn("[LxMusicSearchTab] Search error:", e);
        const failedStatuses = extractProviderStatusesFromError(e);
        if (failedStatuses.length > 0) {
          setProviderStatuses(failedStatuses);
        }
        setSearchError("网络连接失败或服务暂不可用，请重试。");
        showToast("搜索接口响应异常，请重试");
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        if (isCurrentRequest()) setIsSearching(false);
      }
    },
    [
      keyword,
      activeTab,
      searchMode,
      selectedScriptId,
      isTabUsable,
      getPlatformCookie,
      setPlaylistResults,
      setSongResults,
      showToast,
      lxScripts,
    ]
  );

  const triggerSearchOrPromptLogin = useCallback(() => {
    if (isCurrentTabLocked) {
      invalidatePendingSearch();
      setSearchError(null);
      const tabLabel = SOURCE_TABS.find((t) => t.id === activeTab)?.label || "该平台";
      showToast(`「${tabLabel}」尚未登录，请先登录`);
      if (activeTab !== "all" && activeTab !== "lx_custom") {
        setActivePlatform(activeTab as PlatformType);
      }
      openPanel("accountCenter");
      return;
    }
    handleSearch();
  }, [
    isCurrentTabLocked,
    activeTab,
    showToast,
    handleSearch,
    invalidatePendingSearch,
    setActivePlatform,
    openPanel,
  ]);

  // 初始加载：仅在有已登录平台或可用脚本时才触发默认搜索
  useEffect(() => {
    if (isTabUsable("all")) {
      // 示例快捷搜索：结果写入 setState，属派生态同步，静态规则穿透不了调用链
      // eslint-disable-next-line react-hooks/set-state-in-effect
      handleSearch("周杰伦", "all", "songs");
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 切换音源 Tab 时触发
  const handleTabChange = (tab: SearchSourceTab) => {
    setActiveTab(tab);
    setSearchError(null);
    if (!isTabUsable(tab)) {
      invalidatePendingSearch();
      setSongResults([]);
      setPlaylistResults([]);
      return;
    }
    handleSearch(keyword, tab, searchMode);
  };

  // 切换单曲/歌单模式
  const handleModeChange = (mode: SearchMode) => {
    setSearchMode(mode);
    if (isTabUsable(activeTab)) {
      handleSearch(keyword, activeTab, mode);
    } else {
      invalidatePendingSearch();
      setSearchError(null);
    }
  };

  // 排序与过滤处理
  const processedSongs = useMemo(() => {
    let list = [...songResults];

    // 1. 音质过滤
    if (qualityFilter === "24bit") {
      list = list.filter(
        (s) => s.title.includes("24bit") || s.format === "flac" || s.album?.includes("Master")
      );
    } else if (qualityFilter === "flac") {
      list = list.filter((s) => s.format === "flac" || !s.format || s.format === "mp3");
    }

    // 2. 排序
    if (sortField !== "index") {
      list.sort((a, b) => {
        let valA: string | number = "";
        let valB: string | number = "";

        if (sortField === "title") {
          valA = a.title;
          valB = b.title;
        } else if (sortField === "artist") {
          valA = a.artist;
          valB = b.artist;
        } else if (sortField === "album") {
          valA = a.album || "";
          valB = b.album || "";
        } else if (sortField === "duration") {
          valA = a.duration;
          valB = b.duration;
        }

        if (typeof valA === "string" && typeof valB === "string") {
          return sortOrder === "asc" ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }
        return sortOrder === "asc"
          ? (valA as number) - (valB as number)
          : (valB as number) - (valA as number);
      });
    }

    return list;
  }, [songResults, qualityFilter, sortField, sortOrder]);

  const handleSortToggle = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortOrder("asc");
    }
  };

  // 多选逻辑
  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAll = () => {
    if (selectedIds.size === processedSongs.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(processedSongs.map((s) => s.id)));
    }
  };

  // 播放与队列
  const handlePlaySingle = useCallback(
    (song: Song) => {
      const list = processedSongs.length > 0 ? processedSongs : [song];
      const idx = list.findIndex(
        (s) => s.id === song.id && (!song.source || s.source === song.source)
      );
      if (idx >= 0) {
        playQueue(list, idx);
      } else {
        playQueue([song], 0);
      }
      showToast(`正在播放: ${song.title}`);
    },
    [processedSongs, playQueue, showToast]
  );

  const handleAddNextSong = useCallback(
    (song: Song) => {
      insertNext(song);
      showToast(`已将《${song.title}》设置为下一首播放`);
    },
    [insertNext, showToast]
  );

  const handleAddSongToQueue = useCallback(
    (song: Song) => {
      addToQueue(song);
      showToast(`《${song.title}》加到了「接着放」`);
    },
    [addToQueue, showToast]
  );

  const handleDownloadSong = useCallback(
    (song: Song) => {
      addBatchDownloads([song], "lossless");
      showToast(`已添加《${song.title}》至离线下载队列`);
    },
    [addBatchDownloads, showToast]
  );

  const handleArtistSearch = useCallback(
    (artist: string) => {
      updateKeyword(artist);
      handleSearch(artist);
    },
    [updateKeyword, handleSearch]
  );

  const handlePlayAll = () => {
    if (processedSongs.length > 0) {
      playQueue(processedSongs, 0);
      showToast(`${processedSongs.length} 首搜索结果加到了「接着放」`);
    }
  };

  // 批量离线下载
  const handleDownloadSelected = () => {
    const toDownload =
      selectedIds.size > 0 ? processedSongs.filter((s) => selectedIds.has(s.id)) : processedSongs;
    if (toDownload.length > 0) {
      addBatchDownloads(toDownload, "lossless");
      showToast(`已提交 ${toDownload.length} 首歌曲的高解析离线下载任务`);
    }
  };

  const handleBatchAddToQueue = () => {
    const toAdd =
      selectedIds.size > 0 ? processedSongs.filter((s) => selectedIds.has(s.id)) : processedSongs;
    toAdd.forEach((s) => addToQueue(s));
    showToast(`${toAdd.length} 首歌加到了「接着放」`);
  };

  // 歌单卡片点击
  const handleOpenPlaylist = (p: OnlinePlaylistResult) => {
    setSelectedPlaylist({
      id: p.id,
      name: p.name,
      coverImgUrl: p.coverImgUrl,
      creatorName: p.creatorName,
      playCount: p.playCount,
      trackCount: p.trackCount,
      source: p.source,
      description: p.description,
    });
    setIsDrawerOpen(true);
  };

  // 右键菜单
  const handleContextMenu = (e: React.MouseEvent, song: Song) => {
    e.preventDefault();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      song,
    });
  };

  useEffect(() => {
    const handleCloseMenu = () => setContextMenu(null);
    window.addEventListener("click", handleCloseMenu);
    return () => window.removeEventListener("click", handleCloseMenu);
  }, []);

  const renderLockedSourceState = () => {
    const isLxSource = activeTab === "lx_custom";
    const isAllSources = activeTab === "all";
    const platformLabel = SOURCE_TABS.find((tab) => tab.id === activeTab)?.label || activeTab;
    const heading = isAllSources
      ? searchMode === "songs"
        ? "全网音乐搜索链路未开启"
        : "全网歌单检索链路未开启"
      : isLxSource
        ? searchMode === "songs"
          ? "落雪特供音源脚本未启用"
          : "落雪音源歌单功能未开启"
        : searchMode === "songs"
          ? `【${platformLabel}】链路未连接`
          : `【${platformLabel}】歌单检索未开启`;
    const description = isAllSources
      ? "您尚未登录任何网络音乐平台。根据安全规范，未登录状态下全网搜索与母带流解析处于关闭保护状态。"
      : isLxSource
        ? "当前未启用自定义落雪音源脚本。请进入音源管理启用脚本后即可解锁检索。"
        : "未登录的音乐平台默认关闭搜索与歌单链路。请先登录该平台账号以开启在线检索。";

    return (
      <div
        data-state="locked"
        role="status"
        aria-live="polite"
        className="min-h-80 flex flex-col items-center justify-center text-center p-6 sm:p-8 space-y-4"
      >
        <div className="w-16 h-16 bg-ink/[0.07] border border-line flex items-center justify-center text-fg">
          <Lock className="w-8 h-8" />
        </div>
        <div className="space-y-1.5 max-w-md">
          <h4 className="text-[17px] font-semibold text-fg tracking-tight">{heading}</h4>
          <p className="text-body text-fg-tertiary leading-relaxed">{description}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (isLxSource) {
              openManagementModal("lx_scripts");
              return;
            }
            if (!isAllSources) {
              setActivePlatform(activeTab as PlatformType);
            }
            openPanel("accountCenter");
          }}
          className="px-6 py-2.5 bg-ink text-paper hover:bg-ink/85 text-caption font-semibold tracking-tight flex items-center gap-2 cursor-pointer transition-all"
        >
          {isLxSource ? (
            <>
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>打开音源管理配置脚本</span>
            </>
          ) : (
            <>
              <KeyRound className="w-3.5 h-3.5" />
              <span>立即登录账号开启链路</span>
            </>
          )}
        </button>
      </div>
    );
  };

  return (
    <div className="relative w-full h-full min-w-0 flex flex-col gap-5 select-none font-sans overflow-x-hidden">
      {/* ── 顶部控制中枢 Bento ── */}
      <div className="min-w-0 flex flex-col gap-4">
        {/* 第一行：搜索框 + 模式胶囊切换 + 音质过滤与播放全部 */}
        <div className="flex min-w-0 flex-col min-[1800px]:flex-row items-stretch min-[1800px]:items-center justify-between gap-4">
          {/* 搜索框 */}
          <div className="relative flex min-w-0 flex-1 w-full items-center">
            <div className="relative flex min-w-0 w-full items-center bg-surface-content hover:bg-ink/[0.06] focus-within:bg-ink/[0.06] border border-line focus-within:border-ink px-3 sm:px-4 py-2.5 transition-all group">
              <Search className="w-4 h-4 text-fg-secondary shrink-0 mr-3 group-focus-within:scale-110 transition-transform" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => updateKeyword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") triggerSearchOrPromptLogin();
                }}
                placeholder={
                  isCurrentTabLocked
                    ? `【${SOURCE_TABS.find((t) => t.id === activeTab)?.label || "该平台"}】尚未登录，请先登录开启链路...`
                    : "搜索全网海量歌曲、歌手、专辑或落雪特供母带..."
                }
                className="w-full min-w-0 bg-transparent text-body text-fg placeholder:text-fg-tertiary focus:outline-none"
              />
              {keyword && (
                <button
                  type="button"
                  onClick={() => updateKeyword("")}
                  className="w-6 h-6 rounded-full hover:bg-ink/[0.06] flex items-center justify-center text-fg-tertiary hover:text-fg transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={triggerSearchOrPromptLogin}
                disabled={isSearching}
                className={`ml-3 shrink-0 whitespace-nowrap px-5 py-1.5 text-caption font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                  isCurrentTabLocked
                    ? "border border-ink text-fg"
                    : "bg-ink text-paper font-semibold hover:bg-ink/85 disabled:opacity-50"
                }`}
              >
                {isSlow ? (
                  <DrawnRing size={14} />
                ) : isCurrentTabLocked ? (
                  <>
                    <Lock className="w-3 h-3" />
                    <span>需登录</span>
                  </>
                ) : (
                  "检索"
                )}
              </button>
            </div>
          </div>

          {/* 右侧功能组：解析通道模式 & 歌曲/歌单切换 & 音质过滤 */}
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3 w-full min-[1800px]:w-auto justify-start min-[1800px]:justify-end">
            {/* 解析链路通道选择器：全网聚合 vs 纯落雪音源 */}
            <div className="flex items-center bg-ink/[0.05] border border-line p-1">
              <button
                type="button"
                onClick={() => {
                  setResolutionMode("hybrid_racing");
                  showToast("已切换为【通道一：全网智能聚合竞速模式】");
                }}
                className={`px-3 py-1.5 text-caption font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                  resolutionMode === "hybrid_racing"
                    ? "bg-ink text-paper border border-line"
                    : "text-fg-tertiary hover:text-fg"
                }`}
                title="通道一：本地母带直连 + 落雪自定义脚本并发竞速抢答，速度最快，自动容灾兜底"
              >
                <span>智能聚合竞速</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setResolutionMode("lx_only");
                  showToast("已切换为【通道二：纯粹落雪音源模式】");
                }}
                className={`px-3 py-1.5 text-caption font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                  resolutionMode === "lx_only"
                    ? "bg-ink text-paper border border-line"
                    : "text-fg-tertiary hover:text-fg"
                }`}
                title="通道二：100% 仅调用已启用的落雪自定义音源脚本解析，免 VIP 验证，纯净无外部依赖"
              >
                <span>纯落雪音源</span>
              </button>
            </div>

            {/* 歌曲 / 歌单模式切换 */}
            <div className="flex items-center bg-ink/[0.05] border border-line p-1">
              <button
                type="button"
                onClick={() => handleModeChange("songs")}
                className={`px-4 py-1.5 text-caption font-semibold transition-all cursor-pointer ${
                  searchMode === "songs"
                    ? "bg-ink text-paper font-bold border border-line"
                    : "text-fg-secondary hover:text-fg"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Music2 className="w-3.5 h-3.5" />
                  歌曲搜索
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleModeChange("playlists")}
                className={`px-4 py-1.5 text-caption font-semibold transition-all cursor-pointer ${
                  searchMode === "playlists"
                    ? "bg-ink text-paper font-bold border border-line"
                    : "text-fg-secondary hover:text-fg"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <FolderHeart className="w-3.5 h-3.5" />
                  歌单搜索
                </span>
              </button>
            </div>

            {/* 音质过滤 & 播放全部 */}
            {searchMode === "songs" && (
              <div className="flex items-center gap-2">
                <div className="flex items-center bg-ink/[0.05] border border-line p-1 text-caption text-fg-secondary">
                  {(["all", "24bit", "flac"] as QualityFilter[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQualityFilter(q)}
                      className={`px-3 py-1 text-caption font-medium transition-all cursor-pointer ${
                        qualityFilter === q ? "bg-ink text-paper font-semibold" : "hover:text-fg"
                      }`}
                    >
                      {q === "all" ? "全部" : q === "24bit" ? "高解析" : "无损"}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handlePlayAll}
                  disabled={processedSongs.length === 0}
                  className="px-4 py-2 bg-ink text-paper hover:bg-ink/85 text-caption font-semibold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  播放全部
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 第二行：多音源切换 Tab 栏 & 音源管理配置快捷入口 */}
        <div className="flex min-w-0 flex-col min-[1800px]:flex-row items-start min-[1800px]:items-center justify-between gap-4 pt-1 border-t border-line">
          {/* 多音源切换 Tab 栏 */}
          <div className="flex flex-wrap items-center gap-2">
            {SOURCE_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              const isUsable = isTabUsable(tab.id);
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleTabChange(tab.id)}
                  className={`px-3.5 py-1.5 text-caption font-semibold transition-all cursor-pointer flex items-center gap-2 border ${
                    isActive
                      ? "bg-ink text-paper border-line"
                      : isUsable
                        ? "bg-surface-content text-fg-secondary hover:text-fg hover:bg-ink/[0.06] border-line"
                        : "bg-surface-content text-fg-tertiary hover:text-fg-secondary hover:bg-ink/[0.06] border-line"
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${isUsable ? tab.dotColor : "bg-ink/[0.07]"}`}
                  />
                  <span>{tab.label}</span>
                  {!isUsable && <Lock className="w-3 h-3 text-fg-tertiary" />}
                  <span className="text-caption opacity-70 leading-none">{tab.symbol}</span>
                </button>
              );
            })}

            {/* 音源矩阵与脚本配置中枢入口 */}
            <button
              type="button"
              onClick={() => openManagementModal("lx_scripts")}
              className="px-3 py-1.5 bg-ink/[0.07] hover:bg-ink/[0.06] border border-line text-fg hover:text-fg text-caption font-semibold transition-all flex items-center gap-1.5 cursor-pointer ml-1"
              title="管理自定义落雪音源与配置多音源优先级"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-fg-secondary" />
              <span>音源管理</span>
            </button>
          </div>

          {/* 热门搜索标签 */}
          <div className="flex min-w-0 max-w-full w-full min-[1800px]:w-auto items-center gap-2 overflow-x-auto no-scrollbar text-caption text-fg-tertiary min-[1800px]:shrink-0">
            <span className="shrink-0 flex items-center gap-1 text-caption font-semibold text-fg-secondary">
              <Flame className="w-3.5 h-3.5 text-fg-secondary" /> 热搜:
            </span>
            {HOT_SEARCH_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  updateKeyword(tag);
                  if (isCurrentTabLocked) {
                    triggerSearchOrPromptLogin();
                    return;
                  }
                  handleSearch(tag);
                }}
                className="px-2.5 py-1 bg-surface-content hover:bg-ink/[0.06] border border-line hover:border-line text-fg-secondary hover:text-fg text-caption transition-all shrink-0 cursor-pointer"
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        {/* 当选择「落雪母带」Tab 时，展示已安装的特供音源二级切换器 */}
        {activeTab === "lx_custom" && (
          <div className="flex items-center gap-2 pt-2 border-t border-line text-caption">
            <span className="text-fg font-semibold flex items-center gap-1 shrink-0">
              <Sparkles className="w-3.5 h-3.5 text-fg-secondary" /> 当前可用特供脚本:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {lxScripts
                .filter((s) => s.enabled)
                .map((script) => {
                  const isSelected = selectedScriptId === script.id;
                  return (
                    <button
                      key={script.id}
                      type="button"
                      onClick={() => {
                        setSelectedScriptId(script.id);
                        handleSearch(keyword, "lx_custom", searchMode);
                      }}
                      className={`px-2.5 py-1 text-caption font-medium transition-all cursor-pointer flex items-center gap-1.5 border ${
                        isSelected
                          ? "bg-ink text-paper border-line"
                          : "bg-surface-content text-fg-secondary hover:text-fg hover:bg-ink/[0.06] border-line"
                      }`}
                    >
                      <span>{script.name}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        )}
      </div>

      {/* ── 主体展示区 (全宽度、高呼吸感表格与卡片) ── */}
      <div className="flex-1 min-w-0 bg-surface-content border border-line overflow-hidden flex flex-col">
        {isSearching ? (
          <div
            data-state="loading"
            role="status"
            aria-live="polite"
            className="late min-h-80 flex flex-col items-center justify-center text-fg-tertiary gap-3 p-6"
          >
            <DrawnRing size={36} />
            <p className="text-body font-medium">正在各个平台找</p>
          </div>
        ) : isCurrentTabLocked ? (
          renderLockedSourceState()
        ) : searchError ? (
          <div
            data-state="error"
            role="alert"
            aria-live="assertive"
            className="min-h-80 flex flex-col items-center justify-center text-center gap-3 p-6"
          >
            <div className="w-14 h-14 bg-danger/10 border border-danger/40 flex items-center justify-center text-danger">
              <X className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="text-body font-semibold text-fg">搜索请求失败</h4>
              <p className="text-caption text-fg-tertiary">{searchError}</p>
            </div>
            {activeTab === "all" && searchMode === "songs" && providerStatuses.length > 0 && (
              <div className="w-full max-w-xl text-left">
                <SearchProviderStatusBar
                  providerStatuses={providerStatuses}
                  isSearching={isSearching}
                  onRetry={() =>
                    handleSearch(undefined, activeTab, searchMode, { forceRefresh: true })
                  }
                  onOpenSourceConfig={() => openManagementModal()}
                />
              </div>
            )}
            <button
              type="button"
              onClick={() => handleSearch(undefined, activeTab, searchMode, { forceRefresh: true })}
              disabled={isSearching}
              className="inline-flex items-center gap-2 rounded-full border border-line bg-ink/[0.07] px-4 py-2 text-caption font-semibold text-fg transition-colors hover:bg-ink/[0.06] disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              重试
            </button>
          </div>
        ) : searchMode === "songs" ? (
          <div className="flex flex-1 min-h-0 flex-col">
            {activeTab === "all" && providerStatuses.length > 0 && (
              <div className="px-4 pt-3">
                <SearchProviderStatusBar
                  providerStatuses={providerStatuses}
                  isSearching={isSearching}
                  onRetry={() =>
                    handleSearch(undefined, activeTab, searchMode, { forceRefresh: true })
                  }
                  onOpenSourceConfig={() => openManagementModal()}
                />
              </div>
            )}
            {processedSongs.length === 0 ? (
              <div
                data-state="empty"
                role="status"
                aria-live="polite"
                className="min-h-80 flex flex-col items-center justify-center text-fg-tertiary gap-3 p-6"
              >
                <EmptyArt kind="lens" />
                <p className="text-body">没有找到这样的歌，换个词，或者换一个音源试试。</p>
              </div>
            ) : (
              <SearchResultsList
                songs={processedSongs}
                variant="table"
                onPlay={handlePlaySingle}
                onAddNext={handleAddNextSong}
                onAddToQueue={handleAddSongToQueue}
                onDownload={handleDownloadSong}
                isSongOffline={isSongOffline}
                onArtistClick={handleArtistSearch}
                onContextMenu={handleContextMenu}
                selectedIds={selectedIds}
                onToggleSelect={handleToggleSelect}
                onToggleSelectAll={handleSelectAll}
                sort={{ field: sortField, order: sortOrder, onToggle: handleSortToggle }}
                showQualityBadge
              />
            )}
          </div>
        ) : /* 歌单模式网格 */
        playlistResults.length === 0 ? (
          <div
            data-state="empty"
            role="status"
            aria-live="polite"
            className="min-h-80 flex flex-col items-center justify-center text-fg-tertiary gap-3 p-6"
          >
            <EmptyArt kind="lens" />
            <p className="text-body">没有找到这样的歌单，换个词试试。</p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto custom-scrollbar p-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 min-[1800px]:grid-cols-6 gap-5">
            {playlistResults.map((p, idx) => (
              <div
                key={`${p.source}-${p.id}-${idx}`}
                onClick={(event) =>
                  coverTravel.open(event.currentTarget, () => handleOpenPlaylist(p))
                }
                className="group flex flex-col bg-surface-content hover:bg-ink/[0.06] border border-line p-3.5 transition-all hover:scale-[1.03] hover:border-success/40 cursor-pointer"
              >
                <div
                  data-playlist-cover
                  className="relative w-full aspect-square overflow-hidden mb-3 bg-ink/[0.05]"
                >
                  <Image
                    src={p.coverImgUrl || "/default-cover.svg"}
                    alt={p.name}
                    fill
                    className="object-cover group-hover:scale-105 transition-transform duration-500"
                    sizes="240px"
                  />
                  <div className="absolute top-2.5 right-2.5 px-2 py-0.5 bg-sheet text-caption text-fg tabular-nums font-semibold border border-line">
                    {p.source === "netease" ? "网易云" : "QQ音乐"}
                  </div>
                </div>
                <h4 className="text-caption font-bold text-fg line-clamp-2 leading-snug">
                  {p.name}
                </h4>
                <div className="flex items-center justify-between text-caption text-fg-tertiary mt-2">
                  <span className="truncate">{p.creatorName}</span>
                  <span className="tabular-nums">{p.trackCount} 首</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── 底部批量操作悬浮胶囊 ── */}
      <AnimatePresence>
        {selectedIds.size > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: "spring", stiffness: 350, damping: 28 }}
            className="fixed bottom-8 left-1/2 -translate-x-1/2 z-40 bg-surface-float border border-success/40 px-6 py-3.5 flex items-center gap-4 text-caption"
          >
            <div className="flex items-center gap-2 pr-3 border-r border-line">
              <CheckSquare className="w-4 h-4 text-success" />
              <span className="font-bold text-fg text-body">已选择 {selectedIds.size} 首歌曲</span>
            </div>

            <button
              type="button"
              onClick={handleDownloadSelected}
              className="px-4 py-2 bg-emphasis text-emphasis-contrast font-bold hover:brightness-110 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              一键下载已选 (最高母带音质)
            </button>

            <button
              type="button"
              onClick={handleBatchAddToQueue}
              className="px-4 py-2 bg-ink/[0.07] hover:bg-ink/[0.06] text-fg font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <ListPlus className="w-4 h-4" />
              加到接着放
            </button>

            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-3 py-2 hover:bg-ink/[0.06] text-fg-tertiary hover:text-fg transition-colors cursor-pointer"
            >
              取消选择
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── 右键上下文菜单 ── */}
      {contextMenu && contextMenu.song && (
        <div
          style={{ top: contextMenu.y, left: contextMenu.x }}
          className="fixed z-50 min-w-[210px] bg-surface-float border border-line p-2 shadow-float text-caption text-fg"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-1.5 border-b border-line font-bold text-fg truncate max-w-[220px]">
            {contextMenu.song.title}
          </div>
          <div className="py-1 space-y-0.5">
            <button
              type="button"
              onClick={() => {
                if (contextMenu.song) handlePlaySingle(contextMenu.song);
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 hover:bg-success hover:text-fg flex items-center gap-2.5 text-left transition-colors font-medium"
            >
              <Play className="w-3.5 h-3.5" />
              立即播放
            </button>
            <button
              type="button"
              onClick={() => {
                if (contextMenu.song) {
                  insertNext(contextMenu.song);
                  showToast("已设为下一首播放");
                }
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 hover:bg-ink/[0.06] flex items-center gap-2.5 text-left transition-colors"
            >
              <ListPlus className="w-3.5 h-3.5" />
              下一首播放
            </button>
            <button
              type="button"
              onClick={() => {
                if (contextMenu.song) {
                  addToQueue(contextMenu.song);
                  showToast("已加到「接着放」");
                }
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 hover:bg-ink/[0.06] flex items-center gap-2.5 text-left transition-colors"
            >
              <Music2 className="w-3.5 h-3.5" />
              加到接着放
            </button>
            <button
              type="button"
              onClick={() => {
                if (contextMenu.song) {
                  addBatchDownloads([contextMenu.song], "lossless");
                  showToast("已提交离线下载");
                }
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 hover:bg-ink/[0.06] flex items-center gap-2.5 text-left transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              离线缓存最高音质
            </button>
            <div className="h-[1px] bg-ink/[0.07] my-1" />
            <button
              type="button"
              onClick={() => {
                if (contextMenu.song) {
                  navigator.clipboard.writeText(
                    `${contextMenu.song.title} - ${contextMenu.song.artist}`
                  );
                  showToast("已复制歌曲信息到剪贴板");
                }
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 hover:bg-ink/[0.06] flex items-center gap-2.5 text-left transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              复制歌曲名称与艺术家
            </button>
          </div>
        </div>
      )}

      {/* ── 歌单详情抽屉 ── */}
      <PlaylistDetailDrawer
        isOpen={isDrawerOpen}
        playlist={selectedPlaylist}
        onClose={() => coverTravel.close(() => setIsDrawerOpen(false))}
      />

      {/* ── Toast 悬浮提示 ── */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed top-[88px] left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 bg-surface-float border border-success/40 text-success text-caption font-semibold shadow-float flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-success animate-pulse" />
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
