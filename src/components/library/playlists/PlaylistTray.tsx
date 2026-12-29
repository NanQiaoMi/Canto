"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Word } from "@/components/paper/SideSheet";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { useKnownCovers } from "@/hooks/useMissingCovers";
import { DROP_ON_PLAYLIST } from "@/hooks/useSongDrag";
import { LIBRARY_PLAYLIST_ID, readSavedPlaylists } from "@/lib/library/savedPlaylists";
import { addSongsToPlaylist, createPlaylistOf } from "@/store/actions/songMenuActions";
import type { Song } from "@/types/song";
import { playlistCovers } from "./PlaylistCover";
import { NewPlaylist, Spine } from "./PlaylistStack";
import styles from "./PlaylistTray.module.css";

const NEW_ID = "new";
const HEAD = 6;

interface PlaylistTrayProps {
  songs: Song[];
  /** 正拖着歌：指着哪张哪张抽出来，放手就加；不在拖就是点一张 */
  isDragging?: boolean;
  onAdded?: () => void;
  onClose: () => void;
}

/** 从左边推进来的一摞歌单：把歌放到哪张上，就加进哪张 */
export function PlaylistTray({ songs, isDragging, onAdded, onClose }: PlaylistTrayProps) {
  const [lists] = useState(() =>
    readSavedPlaylists().filter(({ id }) => id !== LIBRARY_PLAYLIST_ID)
  );
  const [isNaming, setNaming] = useState(false);
  const trayRef = useRef<HTMLElement>(null);

  const heads = useMemo(() => lists.flatMap((item) => item.songs.slice(0, HEAD)), [lists]);
  const known = useKnownCovers(heads);
  const items = useMemo(() => {
    const covers = new Map(known.map((song) => [song.id, song]));
    return lists.map(({ id, title, cover, songs: own }) => ({
      id,
      title: title || "没起名的歌单",
      count: own.length,
      covers: playlistCovers({
        cover,
        songs: own.slice(0, HEAD).map((song) => covers.get(song.id) ?? song),
      }),
    }));
  }, [lists, known]);

  const choose = (id: string) => {
    if (id === NEW_ID) {
      setNaming(true);
      return;
    }
    addSongsToPlaylist(id, songs);
    (onAdded ?? onClose)();
  };
  const latest = useRef(choose);
  useEffect(() => {
    latest.current = choose;
  });

  useEffect(() => {
    const tray = trayRef.current;
    const handleDrop = (event: Event) => {
      const id = (event.target as HTMLElement).dataset.playlistId;
      if (!id) return;
      event.preventDefault();
      latest.current(id);
    };
    tray?.addEventListener(DROP_ON_PLAYLIST, handleDrop);
    return () => tray?.removeEventListener(DROP_ON_PLAYLIST, handleDrop);
  }, []);

  // 点着选时焦点进来、关掉再回去；拖着时不动焦点
  useEffect(() => {
    if (isDragging) return;
    const before = document.activeElement as HTMLElement | null;
    trayRef.current?.querySelector<HTMLElement>("[data-playlist-id]")?.focus();
    return () => before?.focus?.({ preventScroll: true });
  }, [isDragging]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const count = songs.length === 1 ? `《${songs[0].title}》` : `这 ${songs.length} 首`;
  return createPortal(
    <aside
      ref={trayRef}
      data-playlist-tray=""
      data-library-layer=""
      data-dragging={isDragging || undefined}
      aria-label={`把${count}加进歌单`}
      className={`paper ${styles.tray}`}
    >
      <p className={styles.head}>{isDragging ? "放到一张歌单上" : `把${count}加进`}</p>
      {isNaming ? (
        <NewPlaylist
          onCreate={(name) => {
            const isSaved = createPlaylistOf(
              name,
              songs,
              `新建了「${name}」，放进 ${songs.length} 首歌`
            );
            if (isSaved) (onAdded ?? onClose)();
          }}
          onCancel={onClose}
        />
      ) : (
        <button
          type="button"
          data-playlist-id={NEW_ID}
          onClick={() => choose(NEW_ID)}
          className={styles.create}
        >
          新建一张
        </button>
      )}
      <div data-list className={styles.list}>
        {items.map((item) => (
          <Spine key={item.id} item={item} onOpen={choose} />
        ))}
      </div>
      {!isDragging && (
        <p>
          <Word onClick={onClose}>取消</Word>
        </p>
      )}
    </aside>,
    document.body
  );
}

interface DragGhostProps {
  songs: Song[];
  ghostRef: React.RefObject<HTMLDivElement | null>;
}

/** 跟着鼠标走的那一小张：封面和歌名，多首时写几首 */
export function DragGhost({ songs, ghostRef }: DragGhostProps) {
  return createPortal(
    <div ref={ghostRef} aria-hidden="true" className={`paper ${styles.ghost}`}>
      <span className={styles.thumb}>
        <CoverImage src={songs[0].cover} alt="" fill sizes="44px" className="object-cover" />
      </span>
      <b>{songs.length === 1 ? songs[0].title : `${songs.length} 首歌`}</b>
    </div>,
    document.body
  );
}
