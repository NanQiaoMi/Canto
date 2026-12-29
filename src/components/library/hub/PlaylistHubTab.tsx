"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Word } from "@/components/paper/SideSheet";
import { useKnownCovers } from "@/hooks/useMissingCovers";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import {
  PLAYLISTS_RESTORED,
  putPlaylistBack,
  putSongsBack,
  restorePlaylists,
} from "@/lib/library/playlistUndo";
import {
  LIBRARY_PLAYLIST_ID,
  readSavedPlaylists,
  withLibraryPlaylist,
  writeSavedPlaylists,
} from "@/lib/library/savedPlaylists";
import { resyncPlaylist } from "@/store/actions/playlistImportActions";
import { showUndo } from "@/store/actions/undoActions";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import { useUserAccountStore } from "@/store/userAccountStore";
import type { Playlist, Song } from "@/types/song";
import { playlistCovers } from "../playlists/PlaylistCover";
import { PlaylistDetail, type PlaylistKind } from "../playlists/PlaylistDetail";
import { PlaylistStack, type StackedPlaylist } from "../playlists/PlaylistStack";
import styles from "../playlists/Playlists.module.css";
import { PlaylistImportSheet } from "./PlaylistImportSheet";

const DOWNLOADS_ID = "offline-downloads-vault";
/** 书脊的颜色只看前几首的封面 */
const HEAD = 12;
const SAY_MS = 4000;

const kindOf = (id: string): PlaylistKind =>
  id === LIBRARY_PLAYLIST_ID ? "library" : id === DOWNLOADS_ID ? "downloads" : "own";

export const PlaylistHubTab: React.FC = () => {
  const librarySongs = usePlaylistStore(selectSongs);
  const accountPlaylists = useUserAccountStore((state) => state.userPlaylists);
  const offlineRecords = useOfflineDownloadStore((state) => state.offlineRecords);
  const loadOfflineRecords = useOfflineDownloadStore((state) => state.loadOfflineRecords);
  const isPhone = useMediaQuery("(max-width: 759px)");

  const [playlists, setPlaylists] = useState<Playlist[]>(() =>
    withLibraryPlaylist(readSavedPlaylists())
  );
  const [activeId, setActiveId] = useState<string>(playlists[0].id);
  /** 手机上：正看着一张歌单的里面 */
  const [isOpen, setOpen] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [isResyncing, setIsResyncing] = useState(false);
  const [said, setSaid] = useState<string | null>(null);

  const pageRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  /** 点进歌单前，这一摞滚到了哪里 */
  const stackTop = useRef(0);

  useEffect(() => {
    loadOfflineRecords();
  }, [loadOfflineRecords]);

  // 导入、撤销都直接改存着的那份，听到后重读
  useEffect(() => {
    const reload = () => setPlaylists(withLibraryPlaylist(readSavedPlaylists()));
    window.addEventListener(PLAYLISTS_RESTORED, reload);
    return () => window.removeEventListener(PLAYLISTS_RESTORED, reload);
  }, []);

  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(null), SAY_MS);
    return () => clearTimeout(timer);
  }, [said]);

  const offlineSongs = useMemo<Song[]>(
    () =>
      offlineRecords.map((record) => ({
        id: record.songId,
        title: record.title || "没有歌名",
        artist: record.artist || "未知歌手",
        album: record.album || "",
        duration: record.duration || 0,
        cover: record.cover || "/default-cover.svg",
        lyrics: record.lyrics,
        translationLyrics: record.translationLyrics,
        source: record.source || "offline",
        audioUrl: `offline://${record.songId}`,
        format: (record as { format?: string }).format,
      })),
    [offlineRecords]
  );

  // 「全部歌曲」和「下载好的歌」都是现取的，存着的那份只当入口
  const allPlaylists = useMemo<Playlist[]>(() => {
    const list = playlists.map((item) =>
      item.id === LIBRARY_PLAYLIST_ID
        ? { ...item, title: "全部歌曲", songs: librarySongs, cover: undefined }
        : { ...item, title: item.title || "没起名的歌单", songs: item.songs ?? [] }
    );
    if (offlineSongs.length > 0) {
      list.splice(1, 0, { id: DOWNLOADS_ID, title: "下载好的歌", songs: offlineSongs });
    }
    return list;
  }, [playlists, offlineSongs, librarySongs]);

  // 一次借齐所有歌单的封面，不用每张各翻一遍曲库
  const heads = useMemo(
    () => allPlaylists.flatMap(({ songs }) => songs.slice(0, HEAD)),
    [allPlaylists]
  );
  const knownHeads = useKnownCovers(heads);
  const stacked = useMemo<StackedPlaylist[]>(() => {
    const items: StackedPlaylist[] = [];
    let at = 0;
    for (const { id, title, cover, songs } of allPlaylists) {
      const size = Math.min(songs.length, HEAD);
      const covers = playlistCovers({ cover, songs: knownHeads.slice(at, at + size) });
      at += size;
      items.push({ id, title, covers, count: songs.length });
    }
    return items;
  }, [allPlaylists, knownHeads]);

  const active = allPlaylists.find(({ id }) => id === activeId) ?? allPlaylists[0];

  // 登录后在账号里发现、但还没导入的歌单
  const waiting = accountPlaylists.filter(
    (found) =>
      !playlists.some(({ origin }) => origin?.platform === found.source && origin.id === found.id)
  ).length;

  const savePlaylists = useCallback((next: Playlist[]) => {
    setPlaylists(next);
    const saved = writeSavedPlaylists(
      next.map((item) => (item.id === LIBRARY_PLAYLIST_ID ? { ...item, songs: [] } : item))
    );
    if (!saved) setSaid("浏览器里存不下了，这次的改动刷新后会丢，先删掉几张不用的歌单");
    return saved;
  }, []);

  const scroller = () => pageRef.current?.closest("main");

  const open = useCallback((id: string) => {
    stackTop.current = scroller()?.scrollTop ?? 0;
    setActiveId(id);
    setOpen(true);
  }, []);
  const back = useCallback(() => setOpen(false), []);

  // 手机上进去从头看，返回时回到原来那张
  const wasOpen = useRef(false);
  useEffect(() => {
    if (!isPhone || wasOpen.current === isOpen) return;
    wasOpen.current = isOpen;
    const main = scroller();
    if (isOpen) {
      if (main) main.scrollTop = 0;
      backRef.current?.focus({ preventScroll: true });
      return;
    }
    if (main) main.scrollTop = stackTop.current;
    pageRef.current
      ?.querySelector<HTMLElement>('[data-playlist-id][aria-current="true"]')
      ?.focus({ preventScroll: true });
  }, [isOpen, isPhone]);

  const isInside = isPhone && isOpen;
  useEffect(() => {
    if (!isInside || showImport) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      // 上面还开着歌曲菜单之类的，先让它关
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelectorAll("[data-library-layer]").length > 1) return;
      back();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isInside, showImport, back]);

  const createPlaylist = (title: string) => {
    const now = Date.now();
    const created: Playlist = {
      id: `pl-${now}`,
      title,
      cover: "/default-cover.svg",
      songs: [],
      createdAt: now,
    };
    if (savePlaylists([...playlists, created])) setSaid(`建好了「${title}」`);
    open(created.id);
  };

  const deletePlaylist = (id: string) => {
    const index = playlists.findIndex((item) => item.id === id);
    const removed = playlists[index];
    if (!removed || kindOf(id) !== "own") return;
    savePlaylists(playlists.filter((item) => item.id !== id));
    setOpen(false);
    // 看紧挨着的那张，不跳回最上面
    setActiveId((playlists[index + 1] ?? playlists[index - 1] ?? playlists[0]).id);
    showUndo(`已删除歌单「${removed.title}」`, () => {
      restorePlaylists((lists) => putPlaylistBack(lists, removed, index));
      setActiveId(id);
    });
  };

  const removeSong = useCallback(
    (playlistId: string, songId: string) => {
      const playlist = playlists.find((item) => item.id === playlistId);
      if (!playlist || kindOf(playlistId) !== "own") return;
      const removed = playlist.songs
        .map((song, index) => ({ song, index }))
        .filter(({ song }) => song.id === songId);
      if (removed.length === 0) return;
      savePlaylists(
        playlists.map((item) =>
          item.id === playlistId
            ? { ...item, songs: item.songs.filter((song) => song.id !== songId) }
            : item
        )
      );
      showUndo(`已从「${playlist.title}」移出《${removed[0].song.title}》`, () => {
        restorePlaylists((lists) => putSongsBack(lists, playlistId, removed));
      });
    },
    [playlists, savePlaylists]
  );

  const changePlaylist = (id: string, change: Partial<Playlist>) => {
    if (kindOf(id) !== "own") return;
    savePlaylists(playlists.map((item) => (item.id === id ? { ...item, ...change } : item)));
  };

  const resync = async (origin: NonNullable<Playlist["origin"]>) => {
    setIsResyncing(true);
    try {
      const { title, saved } = await resyncPlaylist(origin);
      setSaid(`「${title}」更新好了，现在 ${saved} 首`);
    } catch (error) {
      setSaid(`没更新成：${error instanceof Error ? error.message : "网络不通"}`);
    }
    setIsResyncing(false);
  };

  return (
    <div ref={pageRef} data-open={isOpen || undefined} className={styles.page}>
      {isInside && (
        <>
          {/* 按 Esc 先回到这一摞，不关曲库 */}
          <span data-library-layer="" hidden />
          <Word ref={backRef} onClick={back} className={styles.back}>
            返回歌单
          </Word>
        </>
      )}
      {said && (
        <p role="status" aria-live="polite" className={styles.say}>
          {said}
        </p>
      )}
      <PlaylistStack
        items={stacked}
        activeId={active.id}
        waiting={waiting}
        onOpen={open}
        onCreate={createPlaylist}
        onImport={() => setShowImport(true)}
      />
      <PlaylistDetail
        key={active.id}
        playlist={active}
        kind={kindOf(active.id)}
        isResyncing={isResyncing}
        onResync={(origin) => void resync(origin)}
        onDelete={deletePlaylist}
        onRemoveSong={removeSong}
        onChange={changePlaylist}
        onSay={setSaid}
      />

      <PlaylistImportSheet
        isOpen={showImport}
        onClose={() => setShowImport(false)}
        saved={playlists}
        onImported={setActiveId}
      />
      {/* 开着导入页时按 Esc 只关这一页 */}
      {showImport && <span data-library-layer="" hidden />}
    </div>
  );
};
