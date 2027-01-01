"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { sheetStyles, Word } from "@/components/paper/SideSheet";
import { useViewportSize } from "@/hooks/useViewportSize";
import { playCardSelectTick, playTactileTick } from "@/lib/audio/tactileSound";
import { discSizeFor } from "@/lib/disc/engrave";
import { songMenu } from "@/lib/songMenu/songMenu";
import { engraveDisc } from "@/services/discEngraver";
import { useFavoritesStore } from "@/store/favoritesStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaylistGroupStore } from "@/store/playlistGroupStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import { useUserAccountStore } from "@/store/userAccountStore";
import type { Song } from "@/types/song";
import { BROWSE_OPTIONS, getShelfEmptyText, type ShelfBrowseType } from "../shelf3dItems";
import {
  readShelfOrder,
  saveShelfOrder,
  SHELF_ORDERS,
  sortShelf,
  useMissingInks,
  type ShelfOrder,
} from "./shelfOrder";
import { ShelfRecord } from "./ShelfRecord";
import { ShelfRow } from "./ShelfRow";
import { ShelfShuffle } from "./shelfShuffle";
import { ShelfStage } from "./ShelfStage";
import {
  buildShelfGroups,
  discSongOf,
  filterSections,
  matchesRecord,
  packShelves,
  readShelfPlaylists,
  turnFacesOut,
  type ShelfRecordItem,
} from "./shelfSections";
import { keepInView, prepareFlight } from "./stageFlight";
import { SIDE, stageLayout } from "./stageLayout";
import { useRecentSongs } from "./useRecentSongs";
import { useShelfPlayback } from "./useShelfPlayback";
import styles from "./RecordShelf.module.css";

const TABS = BROWSE_OPTIONS.map(({ type, label }) => [type, label] as const);
const HINTS: Record<ShelfBrowseType, string> = {
  playlists: "在「曲库」的「歌单」里新建一张，或把平台上的歌单导进来，就会摆到这里。",
  tracks: "把音乐文件拖进「曲库」，就会一首一张摆到这里。",
  favorites: "点歌曲旁边的心，喜欢的歌就会摆到这里。",
  recent: "放过的歌会按先后摆到这里。",
  offline: "把歌存到本地后，断网也能从这里放。",
  daily: "打开「每日推荐」挑好一批，就会摆到这里。",
};
/** 右边滚动条占的地方，朝外摆的封面不能压过去 */
const SCROLLBAR = 16;
/** 书脊全部推进来要多久：最后一张出发的时间加上路上的时间，留点余量 */
const ARRIVE_MS = 1200;
/** 按住左右键时，隔这么久换一张 */
const SWAP_MS = 160;

function useOfflineSongs(isOpen: boolean): Song[] {
  const records = useOfflineDownloadStore((state) => state.offlineRecords);
  const load = useOfflineDownloadStore((state) => state.loadOfflineRecords);
  useEffect(() => {
    if (isOpen) void load();
  }, [isOpen, load]);
  return useMemo(
    () =>
      (records ?? []).map((record) => ({
        id: record.songId,
        title: record.title || "没有名字的歌",
        artist: record.artist || "未知歌手",
        album: record.album || "",
        duration: record.duration || 0,
        cover: record.cover || "/default-cover.svg",
        lyrics: record.lyrics,
        translationLyrics: record.translationLyrics,
        source: (record.source as Song["source"]) || "offline",
        audioUrl: `offline://${record.songId}`,
      })) as Song[],
    [records]
  );
}

/** 方向键在书脊之间走：左右是旁边一张，上下是另一层里最近的一张；搜索时变淡的跳过 */
function neighbourSpine(root: HTMLElement, key: string): HTMLElement | null {
  const records = [...root.querySelectorAll<HTMLElement>("[data-record]:not([data-dimmed])")];
  const here =
    records.find((record) => record.contains(document.activeElement)) ??
    records.find((record) => record.dataset.state !== "in");
  const spineOf = (record?: HTMLElement) =>
    record?.querySelector<HTMLElement>("[data-spine]") ?? null;
  if (!here) return spineOf(records[0]);
  if (key === "ArrowLeft" || key === "ArrowRight") {
    return spineOf(records[records.indexOf(here) + (key === "ArrowRight" ? 1 : -1)]);
  }
  const shelves = [...root.querySelectorAll<HTMLElement>("[data-shelf]")];
  const row = shelves.findIndex((shelf) => shelf.contains(here));
  const next = shelves[row + (key === "ArrowDown" ? 1 : -1)];
  if (!next) return null;
  const x = here.getBoundingClientRect().left;
  const away = (record: HTMLElement) => Math.abs(record.getBoundingClientRect().left - x);
  const [nearest] = [
    ...next.querySelectorAll<HTMLElement>("[data-record]:not([data-dimmed])"),
  ].sort((a, b) => away(a) - away(b));
  return spineOf(nearest);
}

interface RecordShelfProps {
  isOpen?: boolean;
  onClose: () => void;
}

/** 唱片架：一层层书脊，点一张抽到上面的展台看封面和曲目。面板常驻，关上时不画 */
export function RecordShelf({ isOpen = true, onClose }: RecordShelfProps) {
  return isOpen ? <Shelf onClose={onClose} /> : null;
}

function Shelf({ onClose }: { onClose: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const library = usePlaylistStore((state) => state.songs);
  const recent = useRecentSongs();
  const groups = usePlaylistGroupStore((state) => state.groups);
  const favorites = useFavoritesStore((state) => state.favorites);
  const cloudPlaylists = useUserAccountStore((state) => state.userPlaylists);
  const currentSongId = usePlayerStore((state) => state.currentSong?.id);
  const currentCover = usePlayerStore((state) => state.currentSong?.cover);
  const offlineSongs = useOfflineSongs(true);
  // 自建歌单直接写在 localStorage，没有订阅；每次打开重读
  const [customPlaylists] = useState(readShelfPlaylists);

  const [browseType, setBrowseType] = useState<ShelfBrowseType>("playlists");
  /** 书脊已经推进来过的分类；打开和换分类时各推一次，滚动和搜索出来的不推 */
  const [arrivedType, setArrivedType] = useState<ShelfBrowseType | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setArrivedType(browseType), ARRIVE_MS);
    return () => clearTimeout(timer);
  }, [browseType]);
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState<ShelfOrder>(readShelfOrder);
  /** undefined 是还没挑过，打开时自动抽一张；null 是都放回去了 */
  const [openId, setOpenId] = useState<string | null | undefined>(undefined);

  const unsorted = useMemo(
    () =>
      buildShelfGroups(browseType, {
        songs: library,
        offlineSongs,
        favorites,
        recent,
        groups,
        cloudPlaylists,
        customPlaylists,
      }),
    [browseType, library, offlineSongs, favorites, recent, groups, cloudPlaylists, customPlaylists]
  );
  // 单曲一样厚，没有厚薄可排
  const orders =
    browseType === "playlists" ? SHELF_ORDERS : SHELF_ORDERS.filter(([id]) => id !== "size");
  const shownOrder = orders.some(([id]) => id === order) ? order : "own";
  const everything = useMemo(() => unsorted.flat().flatMap((section) => section.items), [unsorted]);
  // 颜色读全了再排，不会一边读一边跳
  const missingInks = useMissingInks(everything, shownOrder === "color");
  const isSortable = missingInks === 0;
  const applied = isSortable ? shownOrder : "own";
  const all = useMemo(() => sortShelf(unsorted, applied), [unsorted, applied]);
  const items = useMemo(() => all.flat().flatMap((section) => section.items), [all]);
  // 歌单不多，搜的时候留在原位、对不上的变淡；单曲可能几千张，只留对得上的
  const isDimming = browseType === "playlists";
  const matched = useMemo(
    () => (query.trim() ? items.filter((item) => matchesRecord(item, query)) : items),
    [items, query]
  );

  const { width, height } = useViewportSize();
  const layout = useMemo(() => stageLayout(width, height), [width, height]);
  const { isNarrow, isShort, isOneLine, spine: spineHeight } = layout;
  const shelves = useMemo(() => {
    const shown = isDimming ? all : filterSections(all, query);
    if (!isNarrow) {
      const room = width - SIDE * 2 - SCROLLBAR;
      return packShelves(shown, room).map((row) => turnFacesOut(row, room, spineHeight));
    }
    // 窄屏排成一行左右划；每 24 张一段，远的不画
    const pieces = shown.flat().flatMap((section) => {
      const parts = [];
      for (let start = 0; start < section.items.length; start += 24) {
        const part = section.items.slice(start, start + 24);
        const [[piece]] = packShelves([[{ ...section, items: part }]], Infinity);
        parts.push({
          ...piece,
          key: `${section.name}-${start}`,
          start,
          total: section.items.length,
        });
      }
      return parts;
    });
    return pieces.length > 0 ? [pieces] : [];
  }, [all, query, isDimming, isNarrow, width, spineHeight]);

  if (openId === undefined && items.length > 0) {
    // 先抽正在放的那张；「全部歌曲」什么都有，不算
    const playing = items.find(
      (item) => item.id !== "pl-all" && item.songs.some(({ id }) => id === currentSongId)
    );
    setOpenId((playing ?? items[0]).id);
  }
  const openItem = matched.find(({ id }) => id === openId) ?? null;
  const browseSongs = useMemo(() => matched.flatMap((item) => item.songs), [matched]);
  const playback = useShelfPlayback(openItem, browseSongs);

  // 换张：先记下现在的样子，等新的排好再从那里动过去
  const flight = useRef<(() => void) | null>(null);
  const show = (next: string | null) => {
    const root = rootRef.current;
    flight.current = root && prepareFlight(root, openItem?.id ?? null, next);
    setOpenId(next);
  };
  useLayoutEffect(() => {
    const run = flight.current;
    flight.current = null;
    if (!run) return;
    // 先看要不要滚：架子一滑起来，量到的就不是最后的位置了
    if (openId && rootRef.current) keepInView(rootRef.current, openId);
    run();
  }, [openId]);

  /** 多半要点的那张，先在后台把唱片刻好 */
  const aim = (item: ShelfRecordItem) => {
    void engraveDisc(discSongOf(item), discSizeFor(layout.disc, window.devicePixelRatio));
  };
  const putBack = () => {
    playTactileTick({ type: "snap" });
    show(null);
    const spine = [...(rootRef.current?.querySelectorAll<HTMLElement>("[data-record]") ?? [])]
      .find((record) => record.dataset.record === openItem?.id)
      ?.querySelector<HTMLElement>("[data-spine]");
    spine?.focus({ preventScroll: true });
  };
  const close = () => {
    playTactileTick({ type: "snap" });
    onClose();
  };

  // Esc 一层层来：清搜索词、放回唱片、关掉架子。侧边把手也在听 Esc，所以在捕获阶段先接
  const handleEscape = useRef<() => void>(() => undefined);
  useEffect(() => {
    handleEscape.current = () => {
      if (query && document.activeElement?.closest("header")) setQuery("");
      else if (openItem) putBack();
      else close();
    };
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || songMenu.get()) return;
      // 上面还开着别的面板（加进歌单、歌手），先让它关
      const root = rootRef.current;
      const others = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')];
      if (others.some((dialog) => dialog !== root)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      handleEscape.current();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  useEffect(() => {
    const opener = document.activeElement;
    rootRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);

  const swappedAt = useRef(0);
  const handleKeyDown = (event: React.KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (event.ctrlKey || event.metaKey || event.altKey || target.closest("input")) return;
    if (event.key === " " && !target.closest("button")) {
      event.preventDefault();
      event.stopPropagation();
      void playback.play();
      return;
    }
    if (!event.key.startsWith("Arrow") || !rootRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    const isSideways = event.key === "ArrowLeft" || event.key === "ArrowRight";
    if (openItem && isSideways && event.repeat && event.timeStamp - swappedAt.current < SWAP_MS) {
      return;
    }
    const next = neighbourSpine(rootRef.current, event.key);
    const nextId = next?.closest<HTMLElement>("[data-record]")?.dataset.record;
    // 展台开着，左右键直接换上旁边一张
    if (openItem && isSideways) {
      if (!next || !nextId) return;
      swappedAt.current = event.timeStamp;
      playCardSelectTick();
      if (nextId !== openItem.id) show(nextId);
      next.focus({ preventScroll: true });
      return;
    }
    next?.focus({ preventScroll: true });
    next?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  };

  const stage = (
    <ShelfStage
      item={openItem}
      layout={layout}
      songs={playback.songs}
      status={playback.status}
      currentSongId={playback.currentSongId}
      isSpinning={playback.isSpinning}
      isLoaded={playback.isLoaded}
      isPlaying={playback.isPlaying}
      onPlay={() => void playback.play()}
      onPlaySong={playback.playSong}
      onShuffle={playback.playShuffled}
      onEnqueue={playback.enqueue}
      onRetry={playback.retry}
      onBack={putBack}
    />
  );
  const q = query.trim();
  const orderBar = items.length > 1 && (
    <div className={styles.order}>
      <span>排法</span>
      <TextTabs
        label="排法"
        value={shownOrder}
        options={orders}
        onChange={(next) => {
          playTactileTick({ type: "snap" });
          setOrder(next);
          saveShelfOrder(next);
        }}
      />
      <span role="status">{missingInks > 0 && `正在看封面的颜色，还差 ${missingInks} 张`}</span>
    </div>
  );
  const matchedIds = q && isDimming ? new Set(matched.map(({ id }) => id)) : null;

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="唱片架"
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className={`paper ${styles.shelf}`}
      data-narrow={isNarrow || undefined}
      data-short={isShort || undefined}
      style={
        {
          "--h": `${spineHeight}px`,
          "--above": openItem && !isNarrow ? `${layout.stage}px` : "0px",
        } as React.CSSProperties
      }
    >
      <header className={styles.head}>
        <h2>唱片架</h2>
        <div className={styles.tabs}>
          <TextTabs
            label="分类"
            value={browseType}
            options={TABS}
            onChange={(type) => {
              playTactileTick({ type: "snap" });
              setBrowseType(type);
              setOpenId(undefined);
            }}
          />
        </div>
        {isOneLine && orderBar}
        <label className={styles.search}>
          <input
            type="text"
            className={sheetStyles.field}
            aria-label="在唱片架中搜索"
            placeholder="搜歌单或歌曲"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <Word title="关闭（Esc）" onClick={close}>
          关闭
        </Word>
      </header>
      <ShelfShuffle order={applied} rootRef={rootRef} />
      {!isOneLine && orderBar}

      {!isNarrow && stage}
      <div data-shelves>
        {q && matched.length > 0 && (
          <p role="status" className={styles.found}>
            找到 {matched.length} 张
          </p>
        )}
        {matched.length === 0 && (
          <div className={styles.found}>
            <EmptyNote
              art={q ? "lens" : "record"}
              title={getShelfEmptyText(browseType, query)}
              hint={q ? "换个词试试，歌单名、歌名和歌手都能搜。" : HINTS[browseType]}
            />
          </div>
        )}
        {(matched.length > 0 || isDimming) &&
          shelves.map((pieces, row) => (
            <ShelfRow
              key={`${browseType}-${row}`}
              pieces={pieces}
              isNarrow={isNarrow}
              isArriving={arrivedType !== browseType && row < 3}
              openId={openItem?.id}
              height={spineHeight}
              firstCover={row === 0 ? currentCover : undefined}
              render={(item, leaning, artAt, place, isFace) => (
                <ShelfRecord
                  key={item.id}
                  item={item}
                  isOut={item.id === openItem?.id}
                  isLeaning={leaning}
                  isFace={isFace}
                  artAt={artAt}
                  place={place}
                  isDimmed={Boolean(matchedIds && !matchedIds.has(item.id))}
                  onToggle={() => {
                    playCardSelectTick();
                    show(item.id === openItem?.id ? null : item.id);
                  }}
                  onAim={() => aim(item)}
                />
              )}
            />
          ))}
      </div>
      {isNarrow && stage}
    </div>
  );
}
