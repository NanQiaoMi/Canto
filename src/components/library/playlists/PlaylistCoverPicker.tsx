"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Word } from "@/components/paper/SideSheet";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { hasCover } from "@/hooks/useMissingCovers";
import {
  artKindOf,
  drawnSongs,
  drawPlaylistArt,
  toArtCover,
  type ArtSong,
  type PlaylistArtKind,
} from "@/lib/library/playlistArt";
import { inkPalette } from "@/lib/theme/coverInk";
import type { Playlist, Song } from "@/types/song";
import { isPlaceholderCover } from "@/utils/placeholderCover";
import { isInkKnown, readSpineInk, spineInkOf } from "../shelf/spineInk";
import { PlaylistCover } from "./PlaylistCover";
import styles from "./PlaylistCoverPicker.module.css";

type Choice = "collage" | PlaylistArtKind;
const ARTS: PlaylistArtKind[] = ["stripes", "lines", "type"];
const NAMES: Record<Choice, string> = {
  collage: "拼图",
  stripes: "色带",
  lines: "刻线",
  type: "大字",
};
const SIZES = "(max-width: 640px) 45vw, 220px";
/** 同时读几张封面的颜色 */
const READERS = 3;

const realCovers = ({ cover }: Song) =>
  hasCover(cover) && !isPlaceholderCover(cover) ? [cover] : [];
const fieldOf = (covers: string[], title: string) =>
  `rgb(${inkPalette(spineInkOf({ covers, title })).field.join(", ")})`;

/** 几张几张地读封面颜色，每读到一张变一次；关掉面板就不再往下读 */
function useCoverInks(covers: string[]): number {
  const [readCount, setReadCount] = useState(0);
  useEffect(() => {
    let isAlive = true;
    const waiting = covers.filter((cover) => !isInkKnown(cover));
    const readNext = async (): Promise<void> => {
      const cover = waiting.shift();
      if (!isAlive || !cover) return;
      await readSpineInk(cover).catch(() => null);
      if (isAlive) setReadCount((count) => count + 1);
      return readNext();
    };
    for (let i = 0; i < READERS; i++) void readNext();
    return () => {
      isAlive = false;
    };
  }, [covers]);
  return readCount;
}

function stripesNote(songs: ArtSong[], drawn: number): string {
  if (songs.length === 0) return "还没有歌，先空着";
  const unknown = songs.filter(({ duration }) => !(duration > 0)).length;
  const how = drawn < songs.length ? `相邻的歌并成 ${drawn} 条` : "一首一条，宽窄是歌长";
  if (unknown === songs.length) return `${how.split("，")[0]}，不知道歌长，画成一样宽`;
  return unknown > 0 ? `${how}，${unknown} 首不知道多长，按平均画` : how;
}

function linesNote(drawn: ArtSong[], total: number): string {
  if (total === 0) return "还没有歌，先空着";
  const heard = drawn.filter(({ loudness }) => loudness?.length).length;
  const how =
    heard === 0
      ? "都是按歌名刻的"
      : heard === drawn.length
        ? "都是按声音刻的"
        : `${heard} 首按声音刻，其余 ${drawn.length - heard} 首按歌名刻`;
  return drawn.length < total ? `挑了 ${drawn.length} 首，${how}` : how;
}

interface PlaylistCoverPickerProps {
  playlist: Playlist;
  /** 已经补好封面的歌 */
  songs: Song[];
  /** 拼图用哪几张 */
  covers: string[];
  /** 真的听过的歌的响度（0–1），按歌的 id；没有的按歌名刻 */
  sounds?: ReadonlyMap<string, ArrayLike<number>>;
  /** null 是换回拼图 */
  onPick: (cover: string | null) => void;
  onClose: () => void;
}

/** 给歌单挑封面：四种都照这张歌单画出来，点一下就换上 */
export function PlaylistCoverPicker({
  playlist,
  songs,
  covers,
  sounds,
  onPick,
  onClose,
}: PlaylistCoverPickerProps) {
  const { title, cover: saved } = playlist;
  const rootRef = useRef<HTMLElement>(null);

  const plain = useMemo<ArtSong[]>(
    () => songs.map((song) => ({ ...song, duration: Number(song.duration) || 0, color: "" })),
    [songs]
  );
  const drawn = useMemo(
    () => ({ stripes: drawnSongs("stripes", plain), lines: drawnSongs("lines", plain) }),
    [plain]
  );
  // 只读画得到的那几首，歌再多也不会一直读下去
  const wanted = useMemo(
    () => [
      ...new Set([...covers.slice(0, 1), ...drawn.stripes.flatMap((i) => realCovers(songs[i]))]),
    ],
    [covers, drawn, songs]
  );
  const readCount = useCoverInks(wanted);
  const isReading = wanted.some((cover) => !isInkKnown(cover));

  const inked = useMemo<ArtSong[]>(() => {
    const colors = new Map(
      drawn.stripes.map((i) => [i, fieldOf(realCovers(songs[i]), songs[i].title)])
    );
    return plain.map(({ title: name, artist, duration }, i) => ({
      title: name,
      artist,
      duration,
      color: colors.get(i) ?? "",
      loudness: sounds?.get(String(songs[i].id)),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 颜色记在外面，读到一张要重算一次
  }, [plain, drawn, songs, sounds, readCount]);
  const field = fieldOf(covers, title);
  const drawnArts = useMemo(() => {
    const draw = (kind: PlaylistArtKind) =>
      toArtCover(drawPlaylistArt(kind, { title, songs: inked, field }));
    return { stripes: draw("stripes"), lines: draw("lines") };
  }, [title, inked, field]);
  // 大字只看名字和底色，读颜色时不用跟着重排
  const type = useMemo(
    () => toArtCover(drawPlaylistArt("type", { title, songs: [], field })),
    [title, field]
  );
  const arts = { ...drawnArts, type };

  const art = artKindOf(saved);
  const chosen: Choice | null = art ?? (hasCover(saved) ? null : "collage");
  const isOutdated = art !== null && !isReading && arts[art] !== saved;

  const notes: Record<Choice, string> = {
    collage:
      covers.length >= 4
        ? "四首歌的封面"
        : covers.length > 0
          ? "封面不够四张，用第一张"
          : "歌都没有封面，放一张空唱片",
    stripes: stripesNote(plain, drawn.stripes.length),
    lines: linesNote(
      drawn.lines.map((i) => inked[i]),
      songs.length
    ),
    type: "歌单的名字",
  };

  useEffect(() => {
    const root = rootRef.current;
    const opener = document.activeElement;
    root
      ?.querySelector<HTMLElement>('[aria-pressed="true"], [aria-pressed]')
      ?.focus({ preventScroll: true });
    return () => {
      const active = document.activeElement;
      const isLost = !active || active === document.body || root?.contains(active);
      if (isLost && opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, []);

  // 焦点在别处时 Esc 也先关这里；上面还开着菜单或面板就让它们先关
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
      const root = rootRef.current;
      const above = [
        ...document.querySelectorAll('[data-library-layer]:not([hidden]), [role="dialog"]'),
      ].some((layer) => layer !== root && !layer.contains(root));
      if (above) return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const pick = (choice: Choice) => {
    const next = choice === "collage" ? null : arts[choice];
    if (choice === chosen && (next === null || next === saved)) return;
    onPick(next);
  };

  return (
    <section ref={rootRef} data-library-layer="" aria-label="换封面" className={styles.picker}>
      <div className={styles.choices}>
        {(["collage", ...ARTS] as Choice[]).map((choice) => (
          <button
            key={choice}
            type="button"
            data-choice={choice}
            aria-pressed={choice === chosen}
            onClick={() => pick(choice)}
            className={styles.choice}
          >
            {choice === "collage" ? (
              <PlaylistCover covers={covers} sizes={SIZES} className={styles.art} />
            ) : (
              <span aria-hidden="true" className={styles.art}>
                <CoverImage src={arts[choice]} alt="" sizes={SIZES} priority />
              </span>
            )}
            <b>{NAMES[choice]}</b>
            <span className={styles.note}>{notes[choice]}</span>
          </button>
        ))}
      </div>
      <div className={styles.end}>
        <Word onClick={onClose}>好了</Word>
        <p role="status">
          {chosen === null
            ? "现在用的是歌单自己带的封面"
            : isOutdated
              ? `「${NAMES[chosen]}」和换上时不一样了，再点一下就换成现在这张`
              : isReading
                ? "正在读封面的颜色"
                : ""}
        </p>
      </div>
    </section>
  );
}
