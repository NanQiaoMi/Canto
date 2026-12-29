import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  extractProviderStatusesFromError,
  mergeAndDeduplicateSongs,
  type SearchProviderStatus,
} from "@/lib/search/onlineSearch";
import {
  blockOf,
  placeName,
  SearchHttpError,
  searchPlaceSongs,
  searchWebPlaylists,
  type SearchMode,
  type SearchPlace,
} from "@/lib/search/webSearch";
import { LXRunner } from "@/lib/sources/lxRunner";
import { multiSourceResolver } from "@/services/MultiSourceResolver";
import { useSearchStore } from "@/store/searchStore";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { useDataManagerStore } from "@/store/useDataManagerStore";
import { useUserAccountStore } from "@/store/userAccountStore";
import type { Song } from "@/types/song";

/** 搜过的词再搜一次直接给结果；刷新页面就没了 */
const remembered = new Map<string, Song[]>();

/** 每个平台一次最多给这么多，全都列出来 */
const MOST_PER_PLACE = 100;

interface SearchChoice {
  query?: string;
  place?: SearchPlace;
  mode?: SearchMode;
  scriptId?: string;
  /** 不用上次的结果，重新去问 */
  again?: boolean;
}

const isIn = (user: { loggedIn: boolean }, cookie: string) =>
  user.loggedIn || cookie.trim().length > 5;

/** 全网搜歌的来龙去脉：能不能搜、正在搜什么、搜到了什么。只有最新的一次说了算 */
export function useWebSearch() {
  const keyword = useDataManagerStore((state) => state.keyword);
  const setKeyword = useDataManagerStore((state) => state.setKeyword);
  const place = useDataManagerStore((state) => state.activeSourceTab);
  const setPlace = useDataManagerStore((state) => state.setActiveSourceTab);
  const mode = useDataManagerStore((state) => state.searchMode);
  const setMode = useDataManagerStore((state) => state.setSearchMode);
  const setSongs = useDataManagerStore((state) => state.setSongResults);
  const setPlaylists = useDataManagerStore((state) => state.setPlaylistResults);
  const savedScriptId = useDataManagerStore((state) => state.selectedScriptId);
  const setScriptId = useDataManagerStore((state) => state.setSelectedScriptId);
  const addRecentSearch = useSearchStore((state) => state.addRecentSearch);
  const lxScripts = useSourceConfigStore((state) => state.lxScripts);
  const getPlatformCookie = useUserAccountStore((state) => state.getPlatformCookie);
  const accounts = useUserAccountStore(
    useShallow((state) => ({
      netease: isIn(state.neteaseUser, state.neteaseCookie),
      qq: isIn(state.qqUser, state.qqCookie),
      kugou: isIn(state.kugouUser, state.kugouCookie),
      kuwo: isIn(state.kuwoUser, state.kuwoCookie),
    }))
  );

  const scripts = useMemo(() => lxScripts.filter(({ enabled }) => enabled), [lxScripts]);
  const script = scripts.find(({ id }) => id === savedScriptId) ?? scripts[0];
  const access = useMemo(
    () => ({ ...accounts, lx: scripts.length > 0 }),
    [accounts, scripts.length]
  );

  const [isSearching, setSearching] = useState(false);
  const [error, setError] = useState<{ text: string; needsLogin: boolean } | null>(null);
  const [statuses, setStatuses] = useState<SearchProviderStatus[]>([]);
  /** 眼前的结果是搜哪个词来的；null 是这次打开后还没搜过 */
  const [searchedFor, setSearchedFor] = useState<string | null>(null);

  const running = useRef<AbortController | null>(null);
  const stop = useCallback(() => {
    running.current?.abort();
    running.current = null;
    setSearching(false);
  }, []);
  useEffect(
    () => () => {
      running.current?.abort();
      running.current = null;
    },
    []
  );

  const search = async (choice: SearchChoice = {}) => {
    const query = (choice.query ?? keyword).trim();
    const at = choice.place ?? place;
    const kind = choice.mode ?? mode;
    stop();
    setError(null);
    setStatuses([]);
    if (!query || blockOf(at, kind, access)) return;

    addRecentSearch(query);
    const chosen = scripts.find(({ id }) => id === choice.scriptId) ?? script;
    const key = [at, at === "lx_custom" ? chosen?.id : "", query.toLowerCase()].join("|");
    const before = kind === "songs" && !choice.again ? remembered.get(key) : undefined;
    if (before) {
      setSongs(before);
      setSearchedFor(query);
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    const isLatest = () => running.current === controller;
    running.current = controller;
    setSearching(true);
    try {
      if (kind === "playlists") {
        const cookies = { netease: getPlatformCookie("netease"), qq: getPlatformCookie("qq") };
        const found = await searchWebPlaylists(at, query, cookies, signal);
        if (!isLatest()) return;
        setPlaylists(found);
      } else {
        let found: Song[];
        if (at === "all") {
          const all = await multiSourceResolver.searchOnlineMusicSegmented(query, {
            signal,
            forceRefresh: choice.again,
          });
          if (!isLatest()) return;
          setStatuses(all.providerStatuses ?? []);
          found = mergeAndDeduplicateSongs([], all.all, MOST_PER_PLACE);
        } else if (at === "lx_custom") {
          found = await LXRunner.search(chosen, query, 1, 100, signal);
        } else {
          found = await searchPlaceSongs(at, query, getPlatformCookie(at), signal);
        }
        if (!isLatest()) return;
        remembered.set(key, found);
        setSongs(found);
      }
      setSearchedFor(query);
    } catch (reason) {
      if (!isLatest()) return;
      console.warn("[useWebSearch]", reason);
      setStatuses(extractProviderStatusesFromError(reason));
      const isExpired = reason instanceof SearchHttpError && reason.status === 401;
      setError({
        text: isExpired
          ? `${at === "all" ? "平台" : placeName(at)}的登录过期了，重新登录一次再搜。`
          : "网络不通，或者平台没有回应，过一会儿再试。",
        needsLogin: isExpired,
      });
    } finally {
      if (isLatest()) {
        running.current = null;
        setSearching(false);
      }
    }
  };

  return {
    keyword,
    place,
    mode,
    access,
    block: blockOf(place, mode, access),
    scripts,
    scriptId: script?.id ?? "",
    isSearching,
    error,
    statuses,
    searchedFor,
    search,
    type: (next: string) => {
      stop();
      setError(null);
      setKeyword(next);
    },
    choosePlace: (next: SearchPlace) => {
      setPlace(next);
      // 换了地方，上一个平台的结果不能留着冒充
      setSongs([]);
      setPlaylists([]);
      setSearchedFor(null);
      void search({ place: next });
    },
    chooseMode: (next: SearchMode) => {
      setMode(next);
      setSearchedFor(null);
      void search({ mode: next });
    },
    chooseScript: (scriptId: string) => {
      setScriptId(scriptId);
      void search({ scriptId });
    },
  };
}
