"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  X,
  Mic,
  Clock,
  Music,
  User,
  Disc,
  Loader2,
  Play,
  Settings2,
  Check,
} from "lucide-react";
import { Button, surfaceClassName } from "@/components/ui/base";
import { useSearchStore, SearchType, FilterType, SourceTabType } from "@/store/searchStore";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { Song } from "@/types/song";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { useQueueStore } from "@/store/queueStore";
import { useSleepTimerStore } from "@/store/sleepTimerStore";
import { type VirtualListHandle } from "@/components/shared/Glass/VirtualList";
import { featureFlags } from "@/lib/perf/featureFlags";
import { parseSearchCommand } from "@/lib/search/commandRouter";
import { executeSearchCommand } from "@/lib/search/commandExecutor";
import { abortOnlineSearchRequest } from "@/lib/search/onlineSearch";
import { SearchProviderStatusBar, SearchResultsList } from "@/components/search/SearchResultsList";

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
}

interface SpeechRecognitionWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
}

interface SearchPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const SEARCH_TYPES: { value: SearchType; label: string; icon: typeof Music }[] = [
  { value: "all", label: "全部", icon: Search },
  { value: "song", label: "歌曲", icon: Music },
  { value: "artist", label: "歌手", icon: User },
  { value: "album", label: "专辑", icon: Disc },
];

// 未接线的平台页签配置，_ 前缀标记保留
const _SOURCE_TABS = [
  { key: "all", label: "全网聚合" },
  { key: "netease", label: "网易云" },
  { key: "qq", label: "QQ 音乐" },
  { key: "kugou", label: "酷狗" },
  { key: "kuwo", label: "酷我" },
];

// 平台音源克制色彩映射（保持暗玻璃基底，仅以低饱和语义色区分平台）
function getSourceChipClass(sourceId: string, active: boolean): string {
  if (!active) {
    return "bg-white/[0.04] text-fg-secondary hover:bg-white/[0.08] hover:text-fg border-line";
  }
  switch (sourceId) {
    case "netease":
      return "bg-red-500/15 text-red-400 border-red-400/35 font-semibold shadow-raise";
    case "qq":
      return "bg-emerald-500/15 text-emerald-400 border-emerald-400/35 font-semibold shadow-raise";
    case "kugou":
      return "bg-sky-500/15 text-sky-400 border-sky-400/35 font-semibold shadow-raise";
    case "kuwo":
      return "bg-amber-500/15 text-amber-400 border-amber-400/35 font-semibold shadow-raise";
    default:
      return "bg-emphasis text-emphasis-contrast border-emphasis font-semibold shadow-glow";
  }
}

export function SearchPanel({ isOpen, onClose }: SearchPanelProps) {
  const query = useSearchStore((state) => state.query);
  const searchType = useSearchStore((state) => state.searchType);
  const activeSourceTab = useSearchStore((state) => state.activeSourceTab);
  const results = useSearchStore((state) => state.results);
  const segmentedResults = useSearchStore((state) => state.segmentedResults);
  const recentSearches = useSearchStore((state) => state.recentSearches);
  const isSearching = useSearchStore((state) => state.isSearching);
  const page = useSearchStore((state) => state.page);
  const pageSize = useSearchStore((state) => state.pageSize);
  const totalResults = useSearchStore((state) => state.totalResults);
  const filters = useSearchStore((state) => state.filters);
  const searchHistory = useSearchStore((state) => state.searchHistory);
  const recentCommands = useSearchStore((state) => state.recentCommands);
  const commandFeedback = useSearchStore((state) => state.commandFeedback);
  const providerStatuses = useSearchStore((state) => state.providerStatuses);
  const onlineSearchError = useSearchStore((state) => state.onlineSearchError);
  const retryOnlineSearch = useSearchStore((state) => state.retryOnlineSearch);
  const setQuery = useSearchStore((state) => state.setQuery);
  const setSearchType = useSearchStore((state) => state.setSearchType);
  const setActiveSourceTab = useSearchStore((state) => state.setActiveSourceTab);
  const search = useSearchStore((state) => state.search);
  const clearSearch = useSearchStore((state) => state.clearSearch);
  const removeRecentSearch = useSearchStore((state) => state.removeRecentSearch);
  const clearRecentSearches = useSearchStore((state) => state.clearRecentSearches);
  const setIsVoiceSearch = useSearchStore((state) => state.setIsVoiceSearch);
  const setPage = useSearchStore((state) => state.setPage);
  const setFilterType = useSearchStore((state) => state.setFilterType);
  const setDurationRange = useSearchStore((state) => state.setDurationRange);
  const _setSourceFilter = useSearchStore((state) => state.setSourceFilter);
  const _clearFilters = useSearchStore((state) => state.clearFilters);
  const _clearHistory = useSearchStore((state) => state.clearHistory);
  const addRecentCommand = useSearchStore((state) => state.addRecentCommand);
  const setCommandFeedback = useSearchStore((state) => state.setCommandFeedback);

  const sourceMatrix = useSourceConfigStore((state) => state.sources);
  const toggleSource = useSourceConfigStore((state) => state.toggleSource);
  const openManagementModal = useSourceConfigStore((state) => state.openManagementModal);
  const songs = usePlaylistStore(selectSongs);
  const songsRef = useRef(songs);
  useEffect(() => {
    songsRef.current = songs;
  }, [songs]);
  const addToQueue = useQueueStore((state) => state.addToQueue);
  const insertNext = useQueueStore((state) => state.insertNext);
  const clearQueue = useQueueStore((state) => state.clearQueue);
  const shuffleQueue = useQueueStore((state) => state.shuffleQueue);
  const playSong = useAudioStore((state) => state.playSong);
  const playQueue = useAudioStore((state) => state.playQueue);
  const setIsPlaying = useAudioStore((state) => state.setIsPlaying);
  const nextSong = useAudioStore((state) => state.nextSong);
  const prevSong = useAudioStore((state) => state.prevSong);
  const setVolume = usePlayerStore((state) => state.setVolume);
  const setSleepTimer = useSleepTimerStore((state) => state.setTimer);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultListRef = useRef<VirtualListHandle>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const [_isInputFocused, setIsInputFocused] = useState(false);
  const [showSourceQuickToggle, setShowSourceQuickToggle] = useState(false);

  const enabledSources = useMemo(() => {
    return Object.values(sourceMatrix).filter((s) => s.enabled);
  }, [sourceMatrix]);

  const dynamicSourceTabs = useMemo(() => {
    const tabs: { key: SourceTabType; label: string; count: number }[] = [
      {
        key: "all",
        label: "全网聚合",
        count: segmentedResults.all.length || totalResults,
      },
    ];

    enabledSources.forEach((src) => {
      let count = 0;
      if (src.id === "netease") count = segmentedResults.netease.length;
      else if (src.id === "qq") count = segmentedResults.qq.length;
      else if (src.id === "kugou") count = segmentedResults.kugou.length;
      else if (src.id === "kuwo") count = segmentedResults.kuwo.length;
      else if (src.id === "qishui") count = segmentedResults.qishui.length;
      else if (src.id === "local") count = segmentedResults.local.length;
      else if (src.id === "lx_custom") count = segmentedResults.lx_custom.length;

      tabs.push({
        key: src.id,
        label: src.name,
        count,
      });
    });

    return tabs;
  }, [enabledSources, segmentedResults, totalResults]);

  const handleMouseEnter = useCallback(() => {
    // Keep panel open
  }, []);

  // Mouse leave auto-retract: If query is empty, immediately close when mouse leaves the floating pill
  const handleMouseLeave = useCallback(() => {
    if (!query || !query.trim()) {
      inputRef.current?.blur();
      setIsInputFocused(false);
      onClose();
    }
  }, [query, onClose]);

  // Click outside to close
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        inputRef.current?.blur();
        setIsInputFocused(false);
        onClose();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen, onClose]);

  // Escape key to close
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        inputRef.current?.blur();
        setIsInputFocused(false);
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Focus input on open
  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  // Debounced search (不依赖 songs，避免后台封面回填反复触发在线搜索)
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (query) {
        search(songsRef.current);
      }
    }, 300);
    return () => clearTimeout(timeoutId);
  }, [query, searchType, filters, search]);

  useEffect(() => () => abortOnlineSearchRequest(), []);

  const handleVoiceSearch = useCallback(() => {
    if (!("webkitSpeechRecognition" in window) && !("SpeechRecognition" in window)) {
      setVoiceFeedback("当前浏览器不支持语音搜索。");
      setIsListening(false);
      setIsVoiceSearch(false);
      return;
    }

    const speechWindow = window as SpeechRecognitionWindow;
    const SpeechRecognition =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    setVoiceFeedback(null);

    const recognition = new SpeechRecognition();
    recognition.lang = "zh-CN";
    recognition.continuous = false;
    recognition.interimResults = false;

    setIsListening(true);
    setIsVoiceSearch(true);

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setQuery(transcript);
      search(songsRef.current);
      setVoiceFeedback(null);
      setIsListening(false);
      setIsVoiceSearch(false);
    };

    recognition.onerror = () => {
      setVoiceFeedback("语音搜索无法启动，请检查麦克风权限。");
      setIsListening(false);
      setIsVoiceSearch(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      setIsVoiceSearch(false);
    };

    try {
      recognition.start();
    } catch {
      setVoiceFeedback("语音搜索启动失败。");
      setIsListening(false);
      setIsVoiceSearch(false);
    }
  }, [search, setIsVoiceSearch, setQuery]);

  const handlePlayAllResults = useCallback(() => {
    if (results.length > 0) {
      playQueue(results, 0);
      onClose();
    }
  }, [results, playQueue, onClose]);

  const handlePlaySong = useCallback(
    (song: Song) => {
      const currentList = results.length > 0 ? results : [song];
      const idx = currentList.findIndex((s) => s.id === song.id);
      if (idx >= 0) {
        playQueue(currentList, idx);
      } else {
        playQueue([song], 0);
      }
      onClose();
    },
    [results, playQueue, onClose]
  );

  const handleAddNext = useCallback(
    (song: Song) => {
      insertNext(song);
    },
    [insertNext]
  );

  const handleAddToQueue = useCallback(
    (song: Song) => {
      addToQueue(song);
    },
    [addToQueue]
  );

  const handleRecentSearchClick = useCallback(
    (searchQuery: string) => {
      setQuery(searchQuery);
      search(songsRef.current);
    },
    [search, setQuery]
  );

  // A new result set starts at the top; the handle is null when the flag is off.
  // "results" is included so shrinking result sets cannot leave a blank oversized window.
  useEffect(() => {
    resultListRef.current?.scrollToTop();
  }, [query, page, activeSourceTab, results]);

  const _handleHistoryClick = useCallback(
    (historyQuery: string) => {
      setQuery(historyQuery);
      search(songsRef.current);
    },
    [search, setQuery]
  );

  const runCommand = useCallback(
    (commandText: string) => {
      const parsed = parseSearchCommand(commandText);
      if (!parsed) {
        search(songsRef.current);
        return;
      }

      executeSearchCommand(parsed, {
        songs: songsRef.current,
        setQuery,
        search,
        addRecentCommand,
        setCommandFeedback,
        clearQueue,
        shuffleQueue,
        addToQueue,
        playSong,
        setIsPlaying,
        nextSong,
        prevSong,
        setVolume,
        setSleepTimer,
        onClose,
      });
    },
    [
      addRecentCommand,
      addToQueue,
      clearQueue,
      nextSong,
      onClose,
      playSong,
      prevSong,
      search,
      setCommandFeedback,
      setIsPlaying,
      setQuery,
      setSleepTimer,
      setVolume,
      shuffleQueue,
    ]
  );

  const totalPages = Math.max(1, Math.ceil(totalResults / pageSize));

  const FILTER_OPTIONS: { value: FilterType; label: string }[] = [
    { value: "all", label: "全部" },
    { value: "title", label: "标题" },
    { value: "artist", label: "歌手" },
    { value: "album", label: "专辑" },
  ];

  const durationOptions = [
    { label: "任意时长", value: "all", range: null },
    { label: "短 (<3m)", value: "short", range: { min: 0, max: 180 } },
    { label: "中 (3-6m)", value: "medium", range: { min: 181, max: 360 } },
    { label: "长 (>6m)", value: "long", range: { min: 361, max: Number.MAX_SAFE_INTEGER } },
  ];

  const _sourceOptions = useMemo(() => {
    const sources = Array.from(new Set(songs.map((song) => song.source).filter(Boolean))).sort();
    return ["all", ...sources];
  }, [songs]);

  const selectedDuration =
    durationOptions.find((option) => {
      if (!option.range && !filters.durationRange) return true;
      return (
        option.range?.min === filters.durationRange?.min &&
        option.range?.max === filters.durationRange?.max
      );
    })?.value || "all";

  const hasDropdownContent =
    Boolean(query) ||
    Boolean(voiceFeedback) ||
    Boolean(commandFeedback) ||
    Boolean(onlineSearchError) ||
    providerStatuses.length > 0 ||
    isSearching ||
    results.length > 0 ||
    recentSearches.length > 0 ||
    searchHistory.length > 0 ||
    recentCommands.length > 0;

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          data-testid="top-search-drawer-container"
          className="fixed top-3 left-1/2 -translate-x-1/2 w-[92vw] max-w-[540px] z-[100] pointer-events-none select-none"
        >
          {/* Floating Search Panel */}
          <motion.div
            ref={containerRef}
            data-testid="top-search-drawer"
            role="dialog"
            aria-label="搜索"
            initial={{ y: -40, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -40, opacity: 0, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            onPointerEnter={handleMouseEnter}
            onPointerLeave={handleMouseLeave}
            className={`${surfaceClassName("float")} w-full flex flex-col pointer-events-auto overflow-hidden text-fg`}
          >
            {/* Input Bar */}
            <div className="flex items-center px-3 py-2 gap-1.5 bg-gradient-to-b from-white/[0.04] to-transparent backdrop-blur-glass">
              <Search className="w-4 h-4 text-fg-tertiary shrink-0 ml-1" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onFocus={() => setIsInputFocused(true)}
                onBlur={() => setIsInputFocused(false)}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    runCommand(query);
                  }
                }}
                placeholder="搜索歌曲、歌手、专辑..."
                aria-label="搜索歌曲、歌手、专辑"
                className="flex-1 bg-transparent px-2 py-1 text-body text-fg placeholder:text-fg-tertiary focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    clearSearch();
                  }}
                  aria-label="清空"
                  className="w-6 h-6 rounded-control hover:bg-white/[0.08] flex items-center justify-center text-fg-tertiary hover:text-fg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60"
                  title="清空"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={handleVoiceSearch}
                aria-label={isListening ? "正在聆听" : "语音搜索"}
                className={`w-7 h-7 rounded-control flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                  isListening
                    ? "bg-red-500/15 text-danger border border-red-400/35 shadow-glow"
                    : "text-fg-secondary hover:bg-white/[0.06] hover:text-fg"
                }`}
                title={isListening ? "正在聆听..." : "语音搜索"}
              >
                <Mic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowSourceQuickToggle((v) => !v)}
                aria-label="音源快速配置与管理"
                aria-expanded={showSourceQuickToggle}
                className={`w-7 h-7 rounded-control flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                  showSourceQuickToggle
                    ? "bg-emphasis text-emphasis-contrast"
                    : "text-fg-secondary hover:bg-white/[0.06] hover:text-fg"
                }`}
                title="音源快速配置与管理"
              >
                <Settings2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭"
                className="w-7 h-7 rounded-control flex items-center justify-center text-fg-tertiary hover:bg-white/[0.06] hover:text-fg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60"
                title="关闭 (Esc)"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Quick Source Toggle Popover */}
            {showSourceQuickToggle && (
              <div className="px-3.5 py-3 bg-surface-content border-t border-b border-line backdrop-blur-glass flex flex-col gap-2 shrink-0">
                <div className="flex items-center justify-between">
                  <span className="text-caption font-semibold text-fg">音源开关</span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSourceQuickToggle(false);
                      openManagementModal();
                    }}
                    className="text-caption text-info hover:text-fg font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 rounded-control px-1"
                  >
                    音源管理 →
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.values(sourceMatrix).map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      aria-pressed={src.enabled}
                      onClick={() => toggleSource(src.id)}
                      className={`px-2.5 py-1 rounded-control text-caption font-medium transition-all flex items-center gap-1.5 border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${getSourceChipClass(
                        src.id,
                        src.enabled
                      )}`}
                    >
                      <span>{src.badgeName}</span>
                      {src.enabled && <Check className="w-3 h-3" />}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Dropdown Body: Only renders when searching or has content */}
            {hasDropdownContent && (
              <div className="flex flex-col border-t border-line overflow-hidden">
                {/* Search Type Filters & Dropdowns Header */}
                <div
                  className="flex items-center justify-between gap-2 px-3.5 py-2 bg-surface-content/70 backdrop-blur-glass border-b border-line shrink-0 overflow-x-auto no-scrollbar scrollbar-hide"
                  style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
                  onWheel={(e) => {
                    if (e.deltaY !== 0) {
                      e.currentTarget.scrollLeft += e.deltaY;
                    }
                  }}
                >
                  <div className="flex items-center gap-1 shrink-0">
                    {SEARCH_TYPES.map((type) => (
                      <button
                        key={type.value}
                        type="button"
                        aria-pressed={searchType === type.value}
                        onClick={() => setSearchType(type.value)}
                        className={`px-2.5 py-1 rounded-control text-caption transition-all flex items-center gap-1 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                          searchType === type.value
                            ? "bg-emphasis text-emphasis-contrast font-semibold shadow-glow"
                            : "bg-white/[0.04] text-fg-secondary hover:bg-white/[0.08] hover:text-fg"
                        }`}
                      >
                        <type.icon className="w-3 h-3" />
                        {type.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      aria-label="筛选字段"
                      value={filters.type}
                      onChange={(e) => setFilterType(e.target.value as FilterType)}
                      className="bg-surface-content hover:bg-white/[0.06] border border-line rounded-control px-2 py-1 text-caption text-fg-secondary focus:outline-none focus:border-emphasis/60 cursor-pointer transition-colors"
                    >
                      {FILTER_OPTIONS.map((opt) => (
                        <option
                          key={opt.value}
                          value={opt.value}
                          className="bg-surface-base text-fg"
                        >
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="时长筛选"
                      value={selectedDuration}
                      onChange={(e) => {
                        const option = durationOptions.find(
                          (item) => item.value === e.target.value
                        );
                        setDurationRange(option?.range ?? null);
                      }}
                      className="bg-surface-content hover:bg-white/[0.06] border border-line rounded-control px-2 py-1 text-caption text-fg-secondary focus:outline-none focus:border-emphasis/60 cursor-pointer transition-colors"
                    >
                      {durationOptions.map((opt) => (
                        <option
                          key={opt.value}
                          value={opt.value}
                          className="bg-surface-base text-fg"
                        >
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Multi-source Dynamic Tabs Bar */}
                {Boolean(query) && (
                  <div
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-surface-base/40 border-b border-line overflow-x-auto no-scrollbar scrollbar-hide shrink-0 select-none"
                    style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
                    onWheel={(e) => {
                      if (e.deltaY !== 0) {
                        e.currentTarget.scrollLeft += e.deltaY;
                      }
                    }}
                  >
                    <span className="text-caption text-fg-tertiary mr-0.5 shrink-0 select-none">
                      音源:
                    </span>
                    {dynamicSourceTabs.map((tab) => {
                      const isSelected = activeSourceTab === tab.key;

                      return (
                        <button
                          key={tab.key}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setActiveSourceTab(tab.key)}
                          className={`px-2.5 py-1 rounded-control text-caption transition-all flex items-center gap-1.5 shrink-0 cursor-pointer select-none border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${getSourceChipClass(
                            tab.key,
                            isSelected
                          )}`}
                        >
                          <span>{tab.label}</span>
                          {tab.count > 0 && (
                            <span className="text-caption opacity-70 font-mono">({tab.count})</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Scrollable Results & History Container */}
                <div className="max-h-[48vh] overflow-y-auto custom-scrollbar flex flex-col p-2.5 gap-2">
                  {/* Feedback */}
                  {(voiceFeedback || commandFeedback) && (
                    <div className="text-caption px-1">
                      {voiceFeedback ? (
                        <span className="text-warning">{voiceFeedback}</span>
                      ) : (
                        <span className="text-fg-secondary">{commandFeedback}</span>
                      )}
                    </div>
                  )}

                  {/* Per-provider Online Search Status (S2) */}
                  {Boolean(query) && (
                    <SearchProviderStatusBar
                      providerStatuses={providerStatuses}
                      errorMessage={onlineSearchError}
                      isSearching={isSearching}
                      onRetry={retryOnlineSearch}
                      onOpenSourceConfig={() => openManagementModal()}
                    />
                  )}

                  {/* History and Commands when no query */}
                  {!query && recentSearches.length > 0 && (
                    <div className="flex flex-col gap-1.5 pt-1">
                      <div className="flex items-center justify-between text-caption text-fg-tertiary px-1">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          最近搜索
                        </span>
                        <button
                          type="button"
                          onClick={clearRecentSearches}
                          className="hover:text-fg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 rounded-control px-1"
                        >
                          清空
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {recentSearches.map((s, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 rounded-control bg-surface-content border border-line text-fg-secondary hover:text-fg text-caption transition-colors overflow-hidden"
                          >
                            <button
                              type="button"
                              onClick={() => handleRecentSearchClick(s)}
                              className="px-2 py-0.5 hover:bg-white/[0.06] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emphasis/60"
                            >
                              {s}
                            </button>
                            <button
                              type="button"
                              aria-label={`移除搜索记录 ${s}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                removeRecentSearch(s);
                              }}
                              className="pr-1.5 py-0.5 text-fg-tertiary hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emphasis/60"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Loading state */}
                  {isSearching && (
                    <div className="py-6 flex items-center justify-center">
                      <Loader2 className="w-5 h-5 text-fg-tertiary animate-spin" />
                    </div>
                  )}

                  {/* Empty State */}
                  {query && !isSearching && results.length === 0 && (
                    <div className="py-5 text-center text-body text-fg-tertiary">
                      未找到与 “{query}” 相关的音乐
                    </div>
                  )}

                  {/* Results List */}
                  {results.length > 0 && (
                    <div className="flex flex-col gap-1 pt-1">
                      <div className="flex items-center justify-between text-caption text-fg-tertiary px-1 py-0.5">
                        <span>搜索结果 ({totalResults})</span>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={handlePlayAllResults}
                          icon={<Play className="w-3 h-3 fill-current" />}
                          title="播放全部搜索结果并加入播放列表"
                        >
                          播放全部
                        </Button>
                      </div>
                      <SearchResultsList
                        variant="compact"
                        virtualized={featureFlags.virtualListSearch}
                        listRef={resultListRef}
                        songs={results}
                        onPlay={handlePlaySong}
                        onAddNext={handleAddNext}
                        onAddToQueue={handleAddToQueue}
                      />

                      {/* Pagination if multiple pages */}
                      {totalPages > 1 && (
                        <div className="flex items-center justify-center gap-3 pt-2 mt-1 border-t border-line">
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={page <= 1}
                            onClick={() => setPage(page - 1)}
                          >
                            上一页
                          </Button>
                          <span className="text-caption text-fg-tertiary font-mono">
                            {page} / {totalPages}
                          </span>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={page >= totalPages}
                            onClick={() => setPage(page + 1)}
                          >
                            下一页
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
