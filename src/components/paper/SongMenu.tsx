"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatArtist } from "@/components/paper/SideSheet";
import { isKeepable } from "@/lib/library/keptSongs";
import { listenForLongPress } from "@/lib/songMenu/longPress";
import { songMenu, type SongMenuRequest } from "@/lib/songMenu/songMenu";
import { keepSongs } from "@/store/actions/keepActions";
import {
  addToPlaylist,
  createPlaylistWith,
  queueLast,
  queueNext,
  readPlaylists,
  showArtist,
} from "@/store/actions/songMenuActions";
import { usePlaylistStore } from "@/store/playlistStore";
import styles from "./SongMenu.module.css";

/** 离屏幕边最少留这么多 */
const MARGIN = 8;

const close = () => songMenu.set(null);

const artistsOf = (artist?: string) =>
  [...new Set((artist ?? "").split(/[;；、]/).map((name) => name.trim()))].filter(
    (name) => name && name !== "未知歌手" && name !== "未知艺术家"
  );

function Item({
  label,
  note,
  disabled,
  onPick,
}: {
  label: string;
  note?: string;
  disabled?: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onPick}
      className={styles.item}
    >
      <span>{label}</span>
      {note && <small>{note}</small>}
    </button>
  );
}

function Playlists({ request, onBack }: { request: SongMenuRequest; onBack: () => void }) {
  const { song } = request;
  const [lists] = useState(readPlaylists);
  const [name, setName] = useState("");
  return (
    <>
      <Item label="返回" onPick={onBack} />
      <div className={`custom-scrollbar ${styles.lists}`}>
        {lists.map((list) => {
          const isIn = list.songs.some((item) => item.id === song.id);
          return (
            <Item
              key={list.id}
              label={list.title}
              note={isIn ? "已经在里面" : `${list.songs.length} 首`}
              disabled={isIn}
              onPick={() => {
                addToPlaylist(list.id, song);
                close();
              }}
            />
          );
        })}
      </div>
      <form
        className={styles.make}
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          createPlaylistWith(name.trim(), song);
          close();
        }}
      >
        <input
          aria-label="新歌单的名字"
          placeholder="新歌单的名字"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" disabled={!name.trim()} className="word-line">
          新建
        </button>
      </form>
    </>
  );
}

function Menu({ request }: { request: SongMenuRequest }) {
  const { song, x, y, options } = request;
  const ref = useRef<HTMLDivElement>(null);
  /** 进到了哪一层：选歌单，或选是哪位歌手 */
  const [picking, setPicking] = useState<"playlist" | "artist" | null>(null);

  // 从点的地方往右下展开，放不下就往回收
  useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    const fit = (at: number, size: number, room: number) =>
      Math.max(MARGIN, Math.min(at, room - size - MARGIN));
    menu.style.left = `${fit(x, menu.offsetWidth, window.innerWidth)}px`;
    menu.style.top = `${fit(y, menu.offsetHeight, window.innerHeight)}px`;
    menu.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
  }, [x, y, picking]);

  useEffect(() => {
    window.addEventListener("resize", close);
    return () => window.removeEventListener("resize", close);
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    // 菜单开着的时候，方向键和空格不能漏出去调音量、暂停
    event.stopPropagation();
    if (event.key === "Tab") {
      event.preventDefault();
      if (!picking) return close();
    }
    const stops = [
      ...ref.current!.querySelectorAll<HTMLElement>('[role="menuitem"], input, [type="submit"]'),
    ];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    const isTyping = event.target instanceof HTMLInputElement;
    const go = (index: number) => {
      event.preventDefault();
      stops[(index + stops.length) % stops.length]?.focus();
    };
    if (event.key === "ArrowDown" || (event.key === "Tab" && !event.shiftKey)) go(at + 1);
    else if (event.key === "ArrowUp" || event.key === "Tab") go(at - 1);
    else if (isTyping) return;
    else if (event.key === "Home") go(0);
    else if (event.key === "End") go(stops.length - 1);
    else if (event.key === "ArrowLeft" && picking) setPicking(null);
  };

  const { before = [], after = [], playNext, playLast } = options;
  const act = (run: () => void) => () => {
    close();
    run();
  };
  const artists = artistsOf(song.artist);
  const canKeep = usePlaylistStore(
    ({ songs }) => isKeepable(song) && !songs.some(({ id }) => id === song.id)
  );

  return (
    <div
      className={`paper ${styles.layer}`}
      // 曲库页自己的 Esc 看到它就让开
      data-library-layer=""
      onClick={(event) => event.target === event.currentTarget && close()}
      onWheel={(event) => event.target === event.currentTarget && close()}
      onContextMenu={(event) => {
        event.preventDefault();
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        ref={ref}
        role="menu"
        aria-label={song.title}
        onKeyDown={handleKeyDown}
        className={styles.menu}
      >
        <p className={styles.song}>
          <b>{song.title}</b>
          <span>
            {picking === "playlist"
              ? "加进哪张歌单"
              : picking === "artist"
                ? "看哪位歌手"
                : formatArtist(song.artist)}
          </span>
        </p>
        {picking === "playlist" ? (
          <Playlists request={request} onBack={() => setPicking(null)} />
        ) : picking === "artist" ? (
          <>
            <Item label="返回" onPick={() => setPicking(null)} />
            <div className={`custom-scrollbar ${styles.lists}`}>
              {artists.map((name) => (
                <Item key={name} label={name} onPick={act(() => showArtist(name))} />
              ))}
            </div>
          </>
        ) : (
          <>
            {before.map(({ label, run }) => (
              <Item key={label} label={label} onPick={act(run)} />
            ))}
            {playNext !== null && (
              <Item label="下一首放" onPick={act(playNext ?? (() => queueNext(song)))} />
            )}
            {playLast !== null && (
              <Item label="加到最后" onPick={act(playLast ?? (() => queueLast(song)))} />
            )}
            <Item label="加进歌单" onPick={() => setPicking("playlist")} />
            {canKeep && <Item label="收进曲库" onPick={act(() => keepSongs([song]))} />}
            {artists.length === 1 && (
              <Item label="看歌手" onPick={act(() => showArtist(artists[0]))} />
            )}
            {artists.length > 1 && (
              <Item
                label="看歌手"
                note={`${artists.length} 位`}
                onPick={() => setPicking("artist")}
              />
            )}
            {after.map(({ label, run }) => (
              <Item key={label} label={label} onPick={act(run)} />
            ))}
          </>
        )}
      </div>
    </div>
  );
}

/** 全站共用的歌曲菜单，挂在最外层一次 */
export function SongMenu() {
  const request = songMenu.use();
  const openerRef = useRef<HTMLElement | null>(null);
  useEffect(listenForLongPress, []);
  useLayoutEffect(() => {
    if (request) return;
    // 菜单里点过东西之后焦点落空了，送回打开它的那一行
    if (document.activeElement === document.body) {
      openerRef.current?.focus({ preventScroll: true });
    }
    openerRef.current = null;
  }, [request]);
  useEffect(() => {
    const remember = () => {
      const active = document.activeElement;
      if (!songMenu.get() && active instanceof HTMLElement) openerRef.current = active;
    };
    document.addEventListener("contextmenu", remember, true);
    return () => document.removeEventListener("contextmenu", remember, true);
  }, []);
  return request && <Menu key={`${request.song.id}-${request.x}-${request.y}`} request={request} />;
}
