import { create } from "zustand";
import { Song } from "@/types/song";
import { multiSourceResolver, SegmentedSearchResults } from "@/services/MultiSourceResolver";
import { isAbortError } from "@/lib/playback/requestCoordinator";
import {
  abortOnlineSearchRequest,
  beginOnlineSearchRequest,
  extractProviderStatusesFromError,
  isCurrentOnlineSearch,
  type SearchProviderStatus,
} from "@/lib/search/onlineSearch";
import {
  MAX_RECENT_SEARCHES,
  MAX_SEARCH_HISTORY,
  computeTabPagedResults,
  defaultFilters,
  filterAndPageSongs,
  initialSegmented,
} from "./search/helpers";
import type { Filters, FilterType, SearchType, SourceTabType } from "./search/helpers";

export type { FilterType, SearchType, SourceTabType } from "./search/helpers";

interface SearchState {
  query: string;
  searchType: SearchType;
  activeSourceTab: SourceTabType;
  results: Song[];
  segmentedResults: SegmentedSearchResults;
  providerStatuses: SearchProviderStatus[];
  onlineSearchError: string | null;
  recentSearches: string[];
  isSearching: boolean;
  isVoiceSearch: boolean;
  page: number;
  pageSize: number;
  totalResults: number;
  filters: Filters;
  searchHistory: string[];
  lastSearchSongs: Song[];
  recentCommands: string[];
  commandFeedback: string | null;

  setQuery: (query: string) => void;
  setSearchType: (type: SearchType) => void;
  setActiveSourceTab: (tab: SourceTabType) => void;
  search: (songs: Song[], options?: { forceRefresh?: boolean }) => void;
  retryOnlineSearch: () => void;
  clearSearch: () => void;
  addRecentSearch: (query: string) => void;
  clearRecentSearches: () => void;
  setIsVoiceSearch: (isVoice: boolean) => void;
  removeRecentSearch: (query: string) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  setFilterType: (type: FilterType) => void;
  setDurationRange: (range: { min: number; max: number } | null) => void;
  setSourceFilter: (source: string) => void;
  clearFilters: () => void;
  addToHistory: (query: string) => void;
  clearHistory: () => void;
  addRecentCommand: (command: string) => void;
  setCommandFeedback: (message: string | null) => void;
}

export const useSearchStore = create<SearchState>((set, get) => ({
  query: "",
  searchType: "all",
  activeSourceTab: "all",
  results: [],
  segmentedResults: initialSegmented,
  providerStatuses: [],
  onlineSearchError: null,
  recentSearches: [],
  isSearching: false,
  isVoiceSearch: false,
  page: 1,
  pageSize: 100,
  totalResults: 0,
  filters: { ...defaultFilters },
  searchHistory: [],
  lastSearchSongs: [],
  recentCommands: [],
  commandFeedback: null,

  setQuery: (query) => set({ query, page: 1 }),

  setSearchType: (type) => {
    set({ searchType: type, page: 1 });
    const { query, search, lastSearchSongs } = get();
    if (query) {
      search(lastSearchSongs);
    }
  },

  setActiveSourceTab: (activeSourceTab) => {
    set({ activeSourceTab, page: 1 });
    const s = get();
    const { paged, total } = computeTabPagedResults(
      activeSourceTab,
      s.segmentedResults,
      s.lastSearchSongs,
      s.query,
      s.searchType,
      s.filters,
      1,
      s.pageSize
    );
    set({ results: paged, totalResults: total });
  },

  search: (songs, options) => {
    const { query, searchType, filters, page, pageSize, lastSearchSongs } = get();
    const localCorpus = songs && songs.length > 0 ? songs : lastSearchSongs;

    if (!query.trim()) {
      abortOnlineSearchRequest();
      set({
        results: [],
        segmentedResults: initialSegmented,
        providerStatuses: [],
        onlineSearchError: null,
        isSearching: false,
        totalResults: 0,
        lastSearchSongs: localCorpus,
      });
      return;
    }

    get().addToHistory(query);

    const { paged: localPaged, total: localTotal } = filterAndPageSongs(
      localCorpus,
      query,
      searchType,
      filters,
      page,
      pageSize
    );

    set({
      results: localPaged,
      totalResults: localTotal,
      isSearching: false,
      onlineSearchError: null,
      lastSearchSongs: localCorpus,
    });

    if (localTotal > 0) {
      get().addRecentSearch(query);
    }

    if (typeof window !== "undefined") {
      const controller = beginOnlineSearchRequest();
      set({ isSearching: true, onlineSearchError: null });
      multiSourceResolver
        .searchOnlineMusicSegmented(query, {
          signal: controller.signal,
          forceRefresh: options?.forceRefresh,
        })
        .then((seg) => {
          if (!isCurrentOnlineSearch(controller) || get().query !== query) return;
          const s = get();
          const { paged: newPaged, total: newTotal } = computeTabPagedResults(
            s.activeSourceTab,
            seg,
            localCorpus,
            query,
            s.searchType,
            s.filters,
            s.page,
            s.pageSize
          );

          set({
            results: newPaged,
            segmentedResults: seg,
            providerStatuses: seg.providerStatuses ?? [],
            onlineSearchError: null,
            totalResults: newTotal,
            isSearching: false,
          });
        })
        .catch((err: unknown) => {
          if (
            controller.signal.aborted ||
            isAbortError(err) ||
            !isCurrentOnlineSearch(controller)
          ) {
            return;
          }
          set({
            isSearching: false,
            providerStatuses: extractProviderStatusesFromError(err),
            onlineSearchError: "在线音源检索失败，请重试",
          });
        });
    }
  },

  retryOnlineSearch: () => {
    const { query, lastSearchSongs, search } = get();
    if (!query.trim()) return;
    search(lastSearchSongs, { forceRefresh: true });
  },

  clearSearch: () => {
    abortOnlineSearchRequest();
    set({
      query: "",
      results: [],
      segmentedResults: initialSegmented,
      providerStatuses: [],
      onlineSearchError: null,
      isSearching: false,
      totalResults: 0,
      page: 1,
      commandFeedback: null,
    });
  },

  addRecentSearch: (searchQuery) => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    set((state) => {
      const filtered = state.recentSearches.filter(
        (item) => item.toLowerCase() !== trimmed.toLowerCase()
      );
      return {
        recentSearches: [trimmed, ...filtered].slice(0, MAX_RECENT_SEARCHES),
      };
    });
  },

  clearRecentSearches: () => set({ recentSearches: [] }),
  setIsVoiceSearch: (isVoiceSearch) => set({ isVoiceSearch }),
  removeRecentSearch: (query) =>
    set((state) => ({
      recentSearches: state.recentSearches.filter(
        (item) => item.toLowerCase() !== query.toLowerCase()
      ),
    })),

  setPage: (page) => {
    set({ page });
    const s = get();
    const { paged, total } = computeTabPagedResults(
      s.activeSourceTab,
      s.segmentedResults,
      s.lastSearchSongs,
      s.query,
      s.searchType,
      s.filters,
      page,
      s.pageSize
    );
    set({ results: paged, totalResults: total });
  },

  setPageSize: (pageSize) => {
    set({ pageSize, page: 1 });
    const { search, lastSearchSongs } = get();
    search(lastSearchSongs);
  },

  setFilterType: (type) => {
    set((state) => ({ filters: { ...state.filters, type }, page: 1 }));
    get().setActiveSourceTab(get().activeSourceTab);
  },

  setDurationRange: (range) => {
    set((state) => ({ filters: { ...state.filters, durationRange: range }, page: 1 }));
    get().setActiveSourceTab(get().activeSourceTab);
  },

  setSourceFilter: (source) => {
    set((state) => ({ filters: { ...state.filters, source }, page: 1 }));
    get().search(get().lastSearchSongs);
  },

  clearFilters: () => {
    set({ filters: { ...defaultFilters }, page: 1 });
    get().setActiveSourceTab(get().activeSourceTab);
  },

  addToHistory: (query) => {
    if (!query.trim()) return;
    set((state) => {
      const filtered = state.searchHistory.filter(
        (item) => item.toLowerCase() !== query.toLowerCase()
      );
      return { searchHistory: [query, ...filtered].slice(0, MAX_SEARCH_HISTORY) };
    });
  },

  clearHistory: () => set({ searchHistory: [] }),

  addRecentCommand: (command) => {
    const trimmed = command.trim();
    if (!trimmed) return;
    set((state) => ({
      recentCommands: [trimmed, ...state.recentCommands.filter((item) => item !== trimmed)].slice(
        0,
        5
      ),
    }));
  },

  setCommandFeedback: (commandFeedback) => set({ commandFeedback }),
}));
