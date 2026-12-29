"use client";

import React, { useEffect, useRef, useState } from "react";
import { Word } from "@/components/paper/SideSheet";
import { spineLook } from "../shelf/shelfSections";
import { useSpineInk } from "../shelf/useSpineInk";
import styles from "./Playlists.module.css";

export interface StackedPlaylist {
  id: string;
  title: string;
  count: number;
  /** 书脊的颜色从第一张封面来 */
  covers: string[];
}

interface SpineProps {
  item: StackedPlaylist;
  isActive?: boolean;
  onOpen: (id: string) => void;
}

export const Spine = React.memo(function Spine({ item, isActive, onOpen }: SpineProps) {
  const ink = useSpineInk(item);
  return (
    <button
      type="button"
      data-list-row
      data-playlist-id={item.id}
      data-look={spineLook(item.title)}
      aria-current={isActive ? "true" : undefined}
      aria-label={`${item.title}，${item.count} 首`}
      title={item.title}
      onClick={() => onOpen(item.id)}
      className={styles.spine}
      style={ink as React.CSSProperties}
    >
      <b>{item.title}</b>
      <i>{item.count}</i>
    </button>
  );
});

export interface NewPlaylistProps {
  onCreate: (name: string) => void;
  onCancel: () => void;
}

export function NewPlaylist({ onCreate, onCancel }: NewPlaylistProps) {
  const [name, setName] = useState("");
  return (
    <form
      data-library-layer=""
      className={styles.newOne}
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim()) onCreate(name.trim());
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
        event.stopPropagation();
        onCancel();
      }}
    >
      <input
        type="text"
        autoFocus
        aria-label="新歌单的名字"
        placeholder="给歌单起个名字"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <Word type="submit" disabled={!name.trim()}>
        建好
      </Word>
      <Word onClick={onCancel}>取消</Word>
    </form>
  );
}

interface PlaylistStackProps {
  items: StackedPlaylist[];
  activeId: string;
  /** 账号里还没导入的张数 */
  waiting: number;
  onOpen: (id: string) => void;
  onCreate: (name: string) => void;
  onImport: () => void;
}

/** 歌单一张张平放着摞起来，露出书脊；看着的那张往外抽一点 */
export function PlaylistStack({
  items,
  activeId,
  waiting,
  onOpen,
  onCreate,
  onImport,
}: PlaylistStackProps) {
  const [isNaming, setNaming] = useState(false);
  const stackRef = useRef<HTMLDivElement>(null);

  // 新建、导入的排在最下面，要看得见；只动这一摞，不动整页
  useEffect(() => {
    const stack = stackRef.current;
    const spine = stack?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!stack || !spine) return;
    const top = spine.offsetTop;
    if (top < stack.scrollTop) stack.scrollTop = top;
    const bottom = top + spine.offsetHeight;
    if (bottom > stack.scrollTop + stack.clientHeight)
      stack.scrollTop = bottom - stack.clientHeight;
  }, [activeId, items.length]);

  return (
    <nav aria-label="歌单" className={styles.side}>
      {isNaming ? (
        <NewPlaylist
          onCreate={(name) => {
            onCreate(name);
            setNaming(false);
          }}
          onCancel={() => setNaming(false)}
        />
      ) : (
        <div className={styles.words}>
          <Word onClick={() => setNaming(true)}>新建歌单</Word>
          <Word onClick={onImport}>导入歌单</Word>
        </div>
      )}
      {waiting > 0 && (
        <button type="button" onClick={onImport} className={styles.waiting}>
          账号里还有 {waiting} 张没导入
        </button>
      )}
      <div ref={stackRef} data-list className={styles.stack}>
        {items.map((item) => (
          <Spine key={item.id} item={item} isActive={item.id === activeId} onOpen={onOpen} />
        ))}
      </div>
    </nav>
  );
}
