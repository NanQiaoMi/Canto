"use client";

import React, { useMemo } from "react";
import { X } from "lucide-react";
import type { OnlinePlaylistResult } from "@/app/api/playlist/search/route";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { sheetStyles, Word } from "@/components/paper/SideSheet";
import { Waiting } from "@/components/paper/Waiting";
import { SearchProviderStatusBar } from "@/components/search/SearchResultsList";
import { hasCover } from "@/hooks/useMissingCovers";
import { useOpenedPlaylist } from "@/hooks/useOpenedPlaylist";
import { useWebSearch } from "@/hooks/useWebSearch";
import { PLAYLIST_PLATFORM_NAMES, type PlaylistPlatform } from "@/lib/playlists/platforms";
import {
  arrangeResults,
  hasQualityMarks,
  placeName,
  SEARCH_PLACES,
  type SearchSort,
} from "@/lib/search/webSearch";
import { useAudioStore } from "@/store/audioStore";
import { usePanelStore } from "@/store/panelStore";
import { useSearchStore } from "@/store/searchStore";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { useDataManagerStore } from "@/store/useDataManagerStore";
import { useUserAccountStore, type PlatformType } from "@/store/userAccountStore";
import { PlaylistCover } from "../playlists/PlaylistCover";
import styles from "./Online.module.css";
import { OnlinePlaylist } from "./OnlinePlaylist";
import { OnlineSongList } from "./OnlineSongList";
import { TextTabs } from "./TextTabs";

const SORTS: readonly (readonly [SearchSort, string])[] = [
  ["index", "平台的顺序"],
  ["title", "歌名"],
  ["artist", "歌手"],
  ["album", "专辑"],
  ["duration", "时长"],
];

/** 全网搜歌：一个大搜索框，搜到的歌和曲库里的歌长得一样 */
export const LxMusicSearchTab: React.FC = () => {
  const web = useWebSearch();
  const { keyword, place, mode, block, access, isSearching, error, statuses, searchedFor } = web;

  const songResults = useDataManagerStore((state) => state.songResults);
  const playlistResults = useDataManagerStore((state) => state.playlistResults);
  const quality = useDataManagerStore((state) => state.qualityFilter);
  const setQuality = useDataManagerStore((state) => state.setQualityFilter);
  const sort = useDataManagerStore((state) => state.sortField);
  const setSort = useDataManagerStore((state) => state.setSortField);
  const order = useDataManagerStore((state) => state.sortOrder);
  const setOrder = useDataManagerStore((state) => state.setSortOrder);
  const recent = useSearchStore((state) => state.recentSearches);
  const clearRecent = useSearchStore((state) => state.clearRecentSearches);
  const resolutionMode = useSourceConfigStore((state) => state.resolutionMode);
  const setResolutionMode = useSourceConfigStore((state) => state.setResolutionMode);
  const openManagementModal = useSourceConfigStore((state) => state.openManagementModal);
  const setActivePlatform = useUserAccountStore((state) => state.setActivePlatform);
  const openPanel = usePanelStore((state) => state.openPanel);
  const playQueue = useAudioStore((state) => state.playQueue);
  const { opened, open, close, pageRef } = useOpenedPlaylist<OnlinePlaylistResult>();

  const songs = useMemo(
    () => arrangeResults(songResults, quality, sort, order),
    [songResults, quality, sort, order]
  );
  const isMarked = useMemo(() => hasQualityMarks(songResults), [songResults]);

  const login = () => {
    if (place !== "all" && place !== "lx_custom" && place !== "migu") {
      setActivePlatform(place satisfies PlatformType);
    }
    openPanel("accountCenter");
  };
  const submit = () => {
    if (block === "login") login();
    else if (block === "lx") openManagementModal("lx_scripts");
    else void web.search();
  };
  const searchFor = (query: string) => {
    web.type(query);
    void web.search({ query });
  };
  const chooseSort = (next: SearchSort) => {
    if (next === sort && next !== "index") {
      setOrder(order === "asc" ? "desc" : "asc");
      return;
    }
    setSort(next);
    setOrder("asc");
  };

  const usable = [
    ...SEARCH_PLACES.flatMap(([id, label]) =>
      id in access && access[id as keyof typeof access] ? [label] : []
    ),
    ...(access.lx ? ["洛雪源"] : []),
  ];
  const count = mode === "songs" ? songResults.length : playlistResults.length;
  const about = searchedFor ? `「${searchedFor}」` : "上次";

  const blocked = () => {
    const name = placeName(place);
    switch (block) {
      case "closed":
        return <EmptyNote art="lens" title={`${name}现在接不上`} hint="换一个平台搜。" />;
      case "no-playlists":
        return (
          <EmptyNote
            art="lens"
            title={`${name}还不能搜歌单`}
            hint="只有网易云和 QQ 音乐能搜歌单，也可以改成搜歌。"
          >
            <Word onClick={() => web.chooseMode("songs")}>改成搜歌</Word>
          </EmptyNote>
        );
      case "lx":
        return (
          <EmptyNote
            art="lens"
            title="还没有开着的洛雪源"
            hint="导入或打开一个洛雪脚本，就能用它搜歌。"
          >
            <button type="button" onClick={submit} className={sheetStyles.solid}>
              去打开
            </button>
          </EmptyNote>
        );
      default:
        return (
          <EmptyNote
            art="lens"
            title={place === "all" ? "登录一个平台就能搜" : `登录${name}后才能搜`}
            hint={
              mode === "playlists"
                ? "搜歌单要登录网易云或 QQ 音乐。"
                : place === "all"
                  ? "也可以在音源里打开一个洛雪脚本，不用登录。"
                  : undefined
            }
          >
            <button type="button" onClick={login} className={sheetStyles.solid}>
              登录
            </button>
            {place === "all" && mode === "songs" && (
              <Word onClick={() => openManagementModal("lx_scripts")}>打开洛雪脚本</Word>
            )}
          </EmptyNote>
        );
    }
  };

  const results = () => {
    if (isSearching) {
      return (
        <div data-state="loading">
          <Waiting>{place === "all" ? "正在各个平台找" : `正在${placeName(place)}找`}</Waiting>
        </div>
      );
    }
    if (block) return <div data-state="locked">{blocked()}</div>;
    if (error) {
      return (
        <div data-state="error" role="alert" className={styles.trouble}>
          <b>没搜成</b>
          <p>{error.text}</p>
          <p className={styles.platformWords}>
            {error.needsLogin && <Word onClick={login}>重新登录</Word>}
            <Word onClick={() => void web.search({ again: true })}>再搜一次</Word>
          </p>
        </div>
      );
    }
    if (count === 0) {
      if (searchedFor === null) return null;
      return mode === "songs" ? (
        <EmptyNote
          art="lens"
          title={`没有找到「${searchedFor}」`}
          hint="换个词，或者换一个平台试试。"
        />
      ) : (
        <EmptyNote art="lens" title={`没有找到叫「${searchedFor}」的歌单`} hint="换个词试试。" />
      );
    }
    if (mode === "playlists") {
      return (
        <>
          <p className={styles.found}>
            {about}找到 {count} 张歌单
          </p>
          <ul className={styles.cards}>
            {playlistResults.map((playlist, index) => (
              <li key={`${playlist.source}-${playlist.id}-${index}`}>
                <button
                  type="button"
                  className={styles.card}
                  onClick={(event) => open(event.currentTarget, playlist)}
                >
                  <span data-playlist-cover className={styles.cardCover}>
                    <PlaylistCover
                      covers={hasCover(playlist.coverImgUrl) ? [playlist.coverImgUrl] : []}
                      sizes="220px"
                    />
                  </span>
                  <b title={playlist.name}>{playlist.name}</b>
                  <span>
                    {playlist.trackCount} 首，
                    {PLAYLIST_PLATFORM_NAMES[playlist.source as PlaylistPlatform]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      );
    }
    return (
      <>
        <div className={styles.found}>
          <span>
            {about}找到 {count} 首
          </span>
          {songs.length > 0 && (
            <button type="button" onClick={() => playQueue(songs, 0)} className={sheetStyles.solid}>
              播放全部
            </button>
          )}
        </div>
        <OnlineSongList key={`${place}|${searchedFor}`} songs={songs} onSearchArtist={searchFor}>
          <TextTabs
            label="怎么排"
            value={sort}
            options={SORTS.map(
              ([id, label]) =>
                [id, id === sort && order === "desc" ? `${label}，倒着` : label] as const
            )}
            onChange={chooseSort}
          />
          {(isMarked || quality !== "all") && (
            <TextTabs
              label="音质"
              value={quality}
              options={[
                ["all", "不限音质"],
                ["flac", "写明无损的"],
                ["24bit", "写明高解析的"],
              ]}
              onChange={setQuality}
            />
          )}
          {songs.length === 0 && (
            <EmptyNote
              art="lens"
              title="这些歌都没写明是这种音质"
              hint="没写不等于没有，放的时候会按你选的音质去取。"
            >
              <Word onClick={() => setQuality("all")}>看全部</Word>
            </EmptyNote>
          )}
        </OnlineSongList>
      </>
    );
  };

  return (
    <div ref={pageRef}>
      {opened && (
        <OnlinePlaylist
          playlist={{ ...opened, source: opened.source as PlatformType }}
          via="link"
          onBack={close}
        />
      )}
      <div hidden={opened !== null}>
        <form
          role="search"
          className={styles.search}
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <input
            type="text"
            enterKeyHint="search"
            aria-label={mode === "songs" ? "在网上搜歌" : "在网上搜歌单"}
            placeholder={mode === "songs" ? "歌名或歌手" : "歌单的名字"}
            value={keyword}
            onChange={(event) => web.type(event.target.value)}
          />
          {keyword && (
            <button
              type="button"
              aria-label="清空"
              title="清空"
              onClick={() => web.type("")}
              className={styles.clear}
            >
              <X className="h-6 w-6" />
            </button>
          )}
          <button type="submit" className={styles.go}>
            搜
          </button>
        </form>

        <div className={styles.choices}>
          <TextTabs
            label="搜什么"
            value={mode}
            options={[
              ["songs", "搜歌"],
              ["playlists", "搜歌单"],
            ]}
            onChange={web.chooseMode}
          />
          <TextTabs
            label="在哪里搜"
            value={place}
            options={SEARCH_PLACES}
            onChange={web.choosePlace}
          />
          {place === "lx_custom" && web.scripts.length > 1 && (
            <TextTabs
              label="用哪个洛雪脚本"
              value={web.scriptId}
              options={web.scripts.map(({ id, name }) => [id, name] as const)}
              onChange={web.chooseScript}
            />
          )}
          <div className={styles.route}>
            <span>播放时</span>
            <TextTabs
              label="播放时去哪里取歌"
              value={resolutionMode}
              options={[
                ["hybrid_racing", "所有音源一起找"],
                ["lx_only", "只用洛雪脚本"],
              ]}
              onChange={setResolutionMode}
            />
            <Word onClick={() => openManagementModal("lx_scripts")}>音源管理</Word>
          </div>
          {place === "all" && usable.length > 0 && (
            <p className={styles.usable}>现在能搜：{usable.join("、")}</p>
          )}
        </div>

        {recent.length > 0 && (
          <div className={styles.recent}>
            <span>最近搜过</span>
            {recent.map((term) => (
              <Word key={term} onClick={() => searchFor(term)}>
                {term}
              </Word>
            ))}
            <button type="button" onClick={clearRecent} className={styles.forget}>
              清空记录
            </button>
          </div>
        )}

        <div className={styles.results} aria-live="polite">
          {place === "all" && mode === "songs" && !isSearching && statuses.length > 0 && (
            <SearchProviderStatusBar
              providerStatuses={statuses}
              onRetry={() => void web.search({ again: true })}
              onOpenSourceConfig={() => openManagementModal()}
            />
          )}
          {results()}
        </div>
      </div>
    </div>
  );
};
