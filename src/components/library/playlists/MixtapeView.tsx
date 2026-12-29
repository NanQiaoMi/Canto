"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { saveBlob } from "@/components/audio/AudioTool";
import { formatArtist, Word } from "@/components/paper/SideSheet";
import { useGradualCount } from "@/hooks/useGradualCount";
import { useSlow } from "@/hooks/useSlow";
import * as tape from "@/lib/library/mixtape";
import { songMenuProps } from "@/lib/songMenu/songMenu";
import { localDay } from "@/lib/stats/viewModels";
import type { Playlist, Song } from "@/types/song";
import { formatTime } from "@/utils/formatTime";
import { TextTabs } from "../hub/TextTabs";
import { useSpineInk } from "../shelf/useSpineInk";
import { playlistCovers } from "./PlaylistCover";
import { cardFileName, drawTapeCard, MAX_CARD_SONGS } from "./tapeCard";
import { useTapeDrag, type Drag, type Move } from "./useTapeDrag";
import styles from "./MixtapeView.module.css";

const NOTE_MAX = 120;
const LENGTHS = tape.SIDE_MINUTES.map((value) => [String(value), `${value} 分钟`] as const);

interface SideProps {
  side: tape.TapeSide;
  sideMinutes: number;
  next?: tape.TapeSide;
  currentSongId?: string;
  shown: number;
  drag: Drag | null;
  onPlay: (index: number) => void;
}

/** 一面：左边一块颜色印着大字母，右边是时间、量条和曲目 */
function Side({ side, sideMinutes, next, currentSongId, shown, drag, onPlay }: SideProps) {
  /** 指着哪一行，量条上那一段就留着，别的退下去 */
  const [pointed, setPointed] = useState<number | null>(null);
  const point = (event: React.SyntheticEvent) => {
    const row = (event.target as Element).closest<HTMLElement>("[data-index]");
    setPointed(row ? Number(row.dataset.index) : null);
  };
  const capacity = Math.max(sideMinutes * 60, side.seconds);
  const [waiting] = next?.songs ?? [];
  return (
    <section aria-label={`${side.name} 面`} className={styles.side}>
      <div className={styles.label} aria-hidden="true">
        <b data-long={side.name.length > 1 || undefined}>{side.name}</b>
      </div>
      <div className={styles.body}>
        <p className={styles.used} data-over={side.left < 0 || undefined}>
          {tape.sideText(side)}
        </p>
        <div className={styles.meter} data-pointing={pointed !== null || undefined} aria-hidden>
          {side.songs.map(({ song, index }) => (
            <i
              key={index}
              data-on={pointed === index || undefined}
              data-current={song.id === currentSongId || undefined}
              style={{ width: `${(tape.songSeconds(song) / capacity) * 100}%` }}
            />
          ))}
        </div>
        {side.unknown > 0 && (
          <p className={styles.soft}>有 {side.unknown} 首不知道多长，没算进时间</p>
        )}
        <div
          className={styles.rows}
          onPointerOver={point}
          onPointerLeave={() => setPointed(null)}
          onFocus={point}
          onBlur={() => setPointed(null)}
        >
          {side.songs.map(({ song, index }, at) =>
            index < shown ? (
              <div
                key={index}
                data-list-row
                data-index={index}
                data-lifted={drag?.from === index || undefined}
                data-drop={
                  drag && drag.to !== drag.from && drag.row === index ? drag.edge : undefined
                }
                aria-current={song.id === currentSongId || undefined}
                {...songMenuProps(song)}
                className={styles.row}
              >
                <span className={styles.soft}>{at + 1}</span>
                <button
                  type="button"
                  data-row-main
                  title={song.title}
                  onClick={() => onPlay(index)}
                  className={styles.name}
                >
                  <span className="word-line">{song.title || "没有歌名"}</span>
                </button>
                <span className={`${styles.soft} ${styles.artist}`}>
                  {formatArtist(song.artist)}
                </span>
                <span className={styles.soft}>
                  {tape.songSeconds(song) ? formatTime(song.duration) : "没算"}
                </span>
              </div>
            ) : null
          )}
        </div>
        {next && waiting && side.left > 0 && (
          <p className={styles.soft}>
            下一首《{waiting.song.title}》长 {tape.tapeTime(tape.songSeconds(waiting.song))}
            ，这面放不下，录到 {next.name} 面
          </p>
        )}
      </div>
    </section>
  );
}

/** 歌单名下面的一句话 */
function Note({
  text,
  canEdit,
  onSave,
}: {
  text: string;
  canEdit: boolean;
  onSave(text: string): void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (draft === null && wasOpen.current) openerRef.current?.focus({ preventScroll: true });
    wasOpen.current = draft !== null;
  }, [draft]);

  if (draft === null) {
    return (
      <div className={styles.note}>
        {text && <p>{text}</p>}
        {canEdit && (
          <Word ref={openerRef} onClick={() => setDraft(text)}>
            {text ? "改这句话" : "写一句话"}
          </Word>
        )}
      </div>
    );
  }
  // 平台带来的简介可能本来就超了，不替人截
  const rest = NOTE_MAX - draft.length;
  const save = () => {
    if (rest < 0) return;
    const next = draft.replace(/\s+/g, " ").trim();
    if (next !== text) onSave(next);
    setDraft(null);
  };
  return (
    <form
      data-library-layer=""
      className={styles.note}
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Escape") setDraft(null);
        else if (event.key === "Enter" && event.target instanceof HTMLTextAreaElement) save();
        else return;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <textarea
        autoFocus
        rows={2}
        maxLength={NOTE_MAX}
        aria-label="写给这张歌单的一句话"
        placeholder="写给谁，什么时候听"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <Word type="submit" disabled={rest < 0}>
        写好了
      </Word>
      <Word onClick={() => setDraft(null)}>取消</Word>
      <span className={styles.soft}>{rest < 0 ? `多了 ${-rest} 个字` : `还能写 ${rest} 个字`}</span>
    </form>
  );
}

interface MixtapeViewProps {
  playlist: Playlist;
  songs: Song[];
  currentSongId?: string;
  canEdit: boolean;
  onPlay: (index: number) => void;
  onMove: Move;
  onSaveNote: (text: string) => void;
  onClose: () => void;
}

/** 混音带：把歌单按顺序录成一面一面，能挪歌、写一句话、存成一张卡片 */
export function MixtapeView({
  playlist,
  songs,
  currentSongId,
  canEdit,
  onPlay,
  onMove,
  onSaveNote,
  onClose,
}: MixtapeViewProps) {
  const [minutes, setMinutes] = useState("45");
  const sideMinutes = Number(minutes);
  /** 挪完说给读屏听的话 */
  const [moved, setMoved] = useState("");
  const [saved, setSaved] = useState("");
  const [isSaving, setSaving] = useState(false);
  const isSlow = useSlow(isSaving);
  const boxRef = useRef<HTMLDivElement>(null);
  const chipRef = useRef<HTMLDivElement>(null);
  /** 用键盘挪完，焦点要跟到第几首 */
  const focusAt = useRef<number | null>(null);

  const covers = useMemo(
    () => playlistCovers({ cover: playlist.cover, songs }),
    [playlist.cover, songs]
  );
  const ink = useSpineInk({ covers, title: playlist.title });
  const sides = useMemo(() => tape.splitSides(songs, sideMinutes), [songs, sideMinutes]);
  const shown = useGradualCount(songs.length);
  const order = useMemo(() => songs.map(({ id }) => id).join("\n"), [songs]);
  const { drag, cancelRef } = useTapeDrag(boxRef, chipRef, order, canEdit, onMove);

  // 拖到一半歌少了，这一帧还拿着旧的位置
  const landing =
    drag && Math.max(drag.from, drag.to) < songs.length
      ? tape.placeAfter(songs, drag.from, drag.to, sideMinutes)
      : null;

  useLayoutEffect(() => {
    if (focusAt.current === null) return;
    const row = boxRef.current?.querySelector(`[data-index="${focusAt.current}"]`);
    focusAt.current = null;
    row?.querySelector<HTMLElement>("[data-row-main]")?.focus({ preventScroll: true });
    row?.scrollIntoView?.({ block: "nearest" });
  }, [order]);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    const way = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    const row = (event.target as Element).closest<HTMLElement>("[data-index]");
    if (!canEdit || !way || !row || !event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    event.stopPropagation();
    const from = Number(row.dataset.index);
    const to = from + way;
    if (drag || to < 0 || to >= songs.length) return;
    focusAt.current = to;
    setMoved(
      `《${songs[from].title}》挪到了 ${tape.placeAfter(songs, from, to, sideMinutes).text}`
    );
    onMove(from, to);
  };

  const latestClose = useRef(onClose);
  useEffect(() => {
    latestClose.current = onClose;
  });
  useEffect(() => {
    // 冒泡阶段才关：曲库自己在捕获阶段看有没有 data-library-layer，关早了它会以为没有
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
      if (!cancelRef.current()) {
        if (document.querySelector('[data-library-layer]:not([hidden]), [role="dialog"]')) return;
        latestClose.current();
      }
      event.preventDefault();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [cancelRef]);

  const seconds = sides.reduce((sum, side) => sum + side.seconds, 0);
  const unknown = sides.reduce((sum, side) => sum + side.unknown, 0);
  const total = `${songs.length} 首${seconds > 0 ? `，${tape.tapeTime(seconds)}` : ""}`;

  const saveCard = async () => {
    if (songs.length > MAX_CARD_SONGS) {
      setSaved(
        `没存：一张卡片最多印 ${MAX_CARD_SONGS} 首，这里有 ${songs.length} 首，再多字就看不清了`
      );
      return;
    }
    setSaving(true);
    setSaved("");
    try {
      const { blob, isCoverLost } = await drawTapeCard(
        {
          name: playlist.title,
          note: playlist.description?.trim() ?? "",
          sides,
          sideMinutes,
          total,
          date: localDay(new Date()),
          field: `rgb(${ink["--cover-field"]})`,
          spot: `rgb(${ink["--cover-day"]})`,
        },
        covers
      );
      const file = cardFileName(playlist.title);
      saveBlob(blob, file);
      setSaved(`存好了，去下载里找「${file}」${isCoverLost ? "。封面没取到，印的是空唱片" : ""}`);
    } catch {
      setSaved("没存成：浏览器画不出这张图，关掉几个别的页面再试一次");
    }
    setSaving(false);
  };

  return (
    <div className={styles.tape} style={ink as React.CSSProperties}>
      {/* 按 Esc 先关这一页，不关曲库 */}
      <span data-library-layer="" hidden />
      <header className={styles.head}>
        <h3>混音带</h3>
        <div className={styles.words}>
          {songs.length > 0 && (
            <Word disabled={isSaving} onClick={() => void saveCard()}>
              {isSlow ? "正在画" : "存成卡片"}
            </Word>
          )}
          <Word onClick={onClose}>回到曲目</Word>
        </div>
      </header>
      <p role="status" className={styles.said}>
        {saved}
      </p>
      <Note text={playlist.description?.trim() ?? ""} canEdit={canEdit} onSave={onSaveNote} />
      {songs.length === 0 ? (
        <p className={styles.soft}>这张歌单还没有歌，加几首再来排。</p>
      ) : (
        <>
          <div className={styles.setup}>
            <TextTabs label="一面多长" value={minutes} options={LENGTHS} onChange={setMinutes} />
            <p className={styles.soft}>
              {total}，{tape.tapesText(sides.length)}
              {unknown > 0 && `。${unknown} 首不知道多长，没算进去`}
            </p>
          </div>
          <div
            ref={boxRef}
            data-list
            data-reorder={canEdit || undefined}
            data-dragging={drag ? "" : undefined}
            onKeyDown={handleKeyDown}
            className={styles.sides}
          >
            {sides.map((side, i) =>
              side.songs[0].index < shown ? (
                <React.Fragment key={side.name}>
                  {i > 0 && (
                    <p className={styles.turn}>{i % 2 ? "翻面" : `换第 ${i / 2 + 1} 盘`}</p>
                  )}
                  <Side
                    side={side}
                    sideMinutes={sideMinutes}
                    next={sides[i + 1]}
                    currentSongId={currentSongId}
                    shown={shown}
                    drag={drag}
                    onPlay={onPlay}
                  />
                </React.Fragment>
              ) : null
            )}
            <div ref={chipRef} hidden={!drag} aria-hidden="true" className={styles.chip}>
              {drag && landing && (
                <>
                  <b>{songs[drag.from]?.title}</b>
                  <span>
                    {drag.from === drag.to ? "放在原位" : landing.text}，
                    {tape.sideText(landing.side)}
                  </span>
                </>
              )}
            </div>
          </div>
          {canEdit && songs.length > 1 && (
            <p className={styles.soft}>
              <span className={styles.mouse}>按住一首拖动能换位置，用键盘按 Alt 加上下键。</span>
              <span className={styles.finger}>长按一首再拖动，能换位置。</span>
            </p>
          )}
        </>
      )}
      <p aria-live="polite" className="sr-only">
        {moved}
      </p>
    </div>
  );
}
