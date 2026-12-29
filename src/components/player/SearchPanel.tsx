"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Waiting } from "@/components/paper/Waiting";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import { useSearchStore, SearchType, FilterType, SourceTabType } from "@/store/searchStore";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { Song } from "@/types/song";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { clearQueueWithUndo } from "@/store/actions/undoActions";
import { useQueueStore } from "@/store/queueStore";
import { useSleepTimerStore } from "@/store/sleepTimerStore";
import { type VirtualListHandle } from "@/components/shared/Glass/VirtualList";
import { featureFlags } from "@/lib/perf/featureFlags";
import { parseSearchCommand } from "@/lib/search/commandRouter";
import { executeSearchCommand } from "@/lib/search/commandExecutor";
import { abortOnlineSearchRequest } from "@/lib/search/onlineSearch";
import { SearchProviderStatusBar, SearchResultsList } from "@/components/search/SearchResultsList";
import { EmptyArt } from "@/components/paper/EmptyArt";
import styles from "./SearchPanel.module.css";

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

const SEARCH_TYPES: [SearchType, string][] = [
  ["all", "全部"],
  ["song", "歌曲"],
  ["artist", "歌手"],
  ["album", "专辑"],
];

/** 字越多越小，常见的歌名都能一眼看全 */
function fitQuery(text: string): number {
  const width = Array.from(text).reduce((sum, char) => sum + (char > "\u2e7f" ? 1 : 0.56), 0);
  return Math.max(0.5, Math.min(1, 6.5 / Math.max(width, 1)));
}

// 未接线的平台页签配置，_ 前缀标记保留
const _SOURCE_TABS = [
  { key: "all", label: "全网聚合" },
  { key: "netease", label: "网易云" },
  { key: "qq", label: "QQ 音乐" },
  { key: "kugou", label: "酷狗" },
  { key: "kuwo", label: "酷我" },
];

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
  const shuffleQueue = useQueueStore((state) => state.shuffleQueue);
  const playSong = useAudioStore((state) => state.playSong);
  const playQueue = useAudioStore((state) => state.playQueue);
  const setIsPlaying = useAudioStore((state) => state.setIsPlaying);
  const nextSong = useAudioStore((state) => state.nextSong);
  const prevSong = useAudioStore((state) => state.prevSong);
  const setVolume = usePlayerStore((state) => state.setVolume);
  const setSleepTimer = useSleepTimerStore((state) => state.setTimer);

  const inputRef = useRef<HTMLInputElement>(null);
  const resultListRef = useRef<VirtualListHandle>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const [showSourceQuickToggle, setShowSourceQuickToggle] = useState(false);

  const enabledSources = useMemo(() => {
    return Object.values(sourceMatrix).filter((s) => s.enabled);
  }, [sourceMatrix]);

  const dynamicSourceTabs = useMemo(() => {
    const tabs: { key: SourceTabType; label: string; count: number }[] = [
      {
        key: "all",
        label: "全网",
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

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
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
        clearQueue: clearQueueWithUndo,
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
    { value: "all", label: "不限字段" },
    { value: "title", label: "只对歌名" },
    { value: "artist", label: "只对歌手" },
    { value: "album", label: "只对专辑" },
  ];

  const durationOptions = [
    { label: "任意时长", value: "all", range: null },
    { label: "3 分钟以内", value: "short", range: { min: 0, max: 180 } },
    { label: "3 到 6 分钟", value: "medium", range: { min: 181, max: 360 } },
    { label: "6 分钟以上", value: "long", range: { min: 361, max: Number.MAX_SAFE_INTEGER } },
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

  const hasQuery = Boolean(query);

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="搜索"
      width={780}
      testId="top-search-drawer"
      header={
        <div className={styles.head}>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                runCommand(query);
              }
            }}
            placeholder="想听什么"
            aria-label="搜索歌曲、歌手、专辑"
            className={styles.input}
            style={{ "--fit": fitQuery(query) } as React.CSSProperties}
          />
          <div className={`${sheetStyles.acts} ${styles.acts}`}>
            {hasQuery && (
              <Word
                onClick={() => {
                  setQuery("");
                  clearSearch();
                  inputRef.current?.focus();
                }}
              >
                清空
              </Word>
            )}
            <Word title="语音搜索" aria-pressed={isListening} onClick={handleVoiceSearch}>
              {isListening ? "正在听" : "语音"}
            </Word>
            <Word title="关闭（Esc）" onClick={onClose}>
              关闭
            </Word>
          </div>
        </div>
      }
      footer={
        results.length > 0 && (
          <>
            <span className="text-soft">找到 {totalResults} 首</span>
            {totalPages > 1 && (
              <span className={sheetStyles.acts}>
                <Word disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  上一页
                </Word>
                <span className="tabular-nums">
                  {page} / {totalPages}
                </span>
                <Word disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                  下一页
                </Word>
              </span>
            )}
            <button type="button" className={sheetStyles.solid} onClick={handlePlayAllResults}>
              播放全部
            </button>
          </>
        )
      }
    >
      <div className={`${sheetStyles.sub} items-center`}>
        <TextTabs
          label="搜什么"
          value={searchType}
          options={SEARCH_TYPES}
          onChange={setSearchType}
        />
        <div className={sheetStyles.acts}>
          <select
            aria-label="筛选字段"
            value={filters.type}
            onChange={(e) => setFilterType(e.target.value as FilterType)}
            className={styles.select}
          >
            {FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <select
            aria-label="时长筛选"
            value={selectedDuration}
            onChange={(e) => {
              const option = durationOptions.find((item) => item.value === e.target.value);
              setDurationRange(option?.range ?? null);
            }}
            className={styles.select}
          >
            {durationOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <Word
            aria-expanded={showSourceQuickToggle}
            onClick={() => setShowSourceQuickToggle(!showSourceQuickToggle)}
          >
            音源
          </Word>
        </div>
      </div>

      {showSourceQuickToggle && (
        <div className={`${sheetStyles.sub} border-t border-line pt-3`}>
          <div role="group" aria-label="音源开关" className="flex flex-wrap gap-x-5 gap-y-2">
            {Object.values(sourceMatrix).map((src) => (
              <label key={src.id} className="flex cursor-pointer items-center gap-2 text-ink">
                <input
                  type="checkbox"
                  checked={src.enabled}
                  onChange={() => toggleSource(src.id)}
                  className="h-4 w-4 accent-spot"
                />
                {src.badgeName}
              </label>
            ))}
          </div>
          <Word
            onClick={() => {
              setShowSourceQuickToggle(false);
              openManagementModal();
            }}
          >
            管理音源
          </Word>
        </div>
      )}

      {hasQuery && (
        <div className={styles.sources}>
          <TextTabs
            label="看哪个音源的结果"
            value={activeSourceTab}
            options={dynamicSourceTabs.map(
              (tab) => [tab.key, tab.count > 0 ? `${tab.label} ${tab.count}` : tab.label] as const
            )}
            onChange={setActiveSourceTab}
          />
        </div>
      )}

      {(voiceFeedback || commandFeedback) && (
        <p role="status" className={`mt-3 shrink-0 ${voiceFeedback ? "text-warning" : "text-ink"}`}>
          {voiceFeedback || commandFeedback}
        </p>
      )}

      {hasQuery && (
        <div className="mt-3 shrink-0 empty:hidden">
          <SearchProviderStatusBar
            providerStatuses={providerStatuses}
            errorMessage={onlineSearchError}
            isSearching={isSearching}
            onRetry={retryOnlineSearch}
            onOpenSourceConfig={() => openManagementModal()}
          />
        </div>
      )}

      <div className={`${sheetStyles.body} mt-[18px]`}>
        {isSearching && results.length === 0 && (
          <Waiting className="py-6 text-soft">正在找</Waiting>
        )}

        {hasQuery && !isSearching && results.length === 0 && (
          <div className="py-6">
            <EmptyArt kind="lens" />
            <b className={sheetStyles.big}>没找到「{query}」</b>
            <p className="mt-2 text-soft">换个说法，或者在「音源」里多开几个。</p>
          </div>
        )}

        {results.length > 0 && (
          <SearchResultsList
            variant="compact"
            virtualized={featureFlags.virtualListSearch}
            listRef={resultListRef}
            songs={results}
            onPlay={handlePlaySong}
            onAddNext={insertNext}
            onAddToQueue={addToQueue}
          />
        )}

        {!hasQuery && recentSearches.length > 0 && (
          <>
            <div className="flex items-baseline justify-between">
              <h3 className={sheetStyles.group}>最近搜过</h3>
              <Word onClick={clearRecentSearches}>清空记录</Word>
            </div>
            <div className={`${styles.recent} mt-2`}>
              {recentSearches.map((term) => (
                <span key={term}>
                  <Word className={styles.term} onClick={() => handleRecentSearchClick(term)}>
                    {term}
                  </Word>
                  <button
                    type="button"
                    aria-label={`移除搜索记录 ${term}`}
                    onClick={() => removeRecentSearch(term)}
                    className={styles.remove}
                  >
                    移除
                  </button>
                </span>
              ))}
            </div>
          </>
        )}
      </div>
    </SideSheet>
  );
}
