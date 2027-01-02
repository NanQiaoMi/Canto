"use client";

import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { singersOf } from "@/components/library/shelf/shelfSections";
import { useSpineInk } from "@/components/library/shelf/useSpineInk";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { EngravedDisc } from "@/components/paper/EngravedDisc";
import { fitTitle } from "@/components/paper/fitTitle";
import { formatArtist, sheetStyles, SideSheet, SongRow, Word } from "@/components/paper/SideSheet";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { useGradualCount } from "@/hooks/useGradualCount";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { hasCover, useKnownCovers } from "@/hooks/useMissingCovers";
import {
  coversOf,
  posterLayout,
  songsOfArtist,
  sortByPlays,
  type PosterCover,
} from "@/lib/library/artistPoster";
import { peekListeningHistory } from "@/lib/stats/listeningHistory";
import { inkPalette } from "@/lib/theme/coverInk";
import { createPlaylistOf } from "@/store/actions/songMenuActions";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaylistStore } from "@/store/playlistStore";
import type { Song } from "@/types/song";
import { formatTime } from "@/utils/formatTime";
import { isPlaceholderCover } from "@/utils/placeholderCover";
import styles from "./ArtistPoster.module.css";

const SHEET_WIDTH = 640;
/** 一格最小约 46 像素，手指还点得准；比这再窄就换成 6 列 */
const WIDE_COLUMNS = 12;
const PHONE_COLUMNS = 6;
/** 名字最大和最高：两个字的名字也不会把封面挤出第一屏 */
const NAME_MAX = 230;
const NAME_ROOM = 240;
/** 手机上五六个字的名字也排得下一行，不会只剩一个字掉到第二行 */
const NAME_LINE_MIN = 56;

const isRealCover = (cover: string | undefined) => hasCover(cover) && !isPlaceholderCover(cover);
/** 没有封面时的陶土橙，和没有封面的唱片同一个颜色，看上去就是线直接刻在海报上 */
const PLAIN_INK = { "--cover-field": inkPalette(null).field.join(" ") } as React.CSSProperties;
const playsText = (plays: number) => (plays > 0 ? `放过 ${plays} 次` : "");

/** 名字铺满整张海报的宽 */
function Name({ text }: { text: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => fitTitle(el, { max: NAME_MAX, room: NAME_ROOM, oneLineMin: NAME_LINE_MIN });
    fit();
    let alive = true;
    if (document.fonts?.status === "loading") {
      void document.fonts.ready.then(() => alive && fit());
    }
    // 盯着名字自己的宽：窗口刚变时面板还没换好版式，那一刻量的是旧宽度
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      fit();
      width = el.clientWidth;
    });
    observer.observe(el);
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [text]);
  return (
    <h2 ref={ref} className={styles.name}>
      {text}
    </h2>
  );
}

interface CollageProps {
  covers: PosterCover[];
  playingId?: string;
  onPlay: (song: Song) => void;
}

const Collage = React.memo(function Collage({ covers, playingId, onPlay }: CollageProps) {
  const isPhone = useMediaQuery("(max-width: 559px)");
  const columns = isPhone ? PHONE_COLUMNS : WIDE_COLUMNS;
  const { tiles, rows, left } = useMemo(
    () =>
      posterLayout(
        covers.map(({ song, weight }) => ({ id: song.id, weight })),
        columns
      ),
    [covers, columns]
  );
  const byId = useMemo(() => new Map(covers.map((item) => [item.song.id, item])), [covers]);

  return (
    <>
      <div
        role="group"
        aria-label="封面，点一张就放"
        className={styles.collage}
        style={
          {
            "--columns": columns,
            "--rows": rows,
          } as React.CSSProperties
        }
      >
        {tiles.map(({ id, x, y, size }, index) => {
          const { song, cover, weight } = byId.get(id)!;
          const isLeftHalf = x + size / 2 <= columns / 2;
          const cells = isLeftHalf ? columns - x : x + size;
          return (
            <button
              key={id}
              type="button"
              className={styles.tile}
              data-tile={id}
              aria-current={id === playingId || undefined}
              aria-label={`播放《${song.title}》${weight > 0 ? `，这张封面的歌${playsText(weight)}` : ""}`}
              onClick={() => onPlay(song)}
              style={
                {
                  gridArea: `${y + 1} / ${x + 1} / span ${size} / span ${size}`,
                  "--order": index,
                } as React.CSSProperties
              }
            >
              <span className={styles.art}>
                <CoverImage
                  src={cover}
                  alt=""
                  sizes={`${Math.ceil((size / columns) * (isPhone ? 100 : SHEET_WIDTH))}${isPhone ? "vw" : "px"}`}
                  className="object-cover"
                />
              </span>
              <span
                aria-hidden="true"
                className={styles.tag}
                data-side={isLeftHalf ? "left" : "right"}
                style={{ maxWidth: `${(cells / size) * 100}%` }}
              >
                {song.title}
              </span>
            </button>
          );
        })}
      </div>
      {left > 0 && <p className={styles.left}>还有 {left} 张封面没排下</p>}
    </>
  );
});

interface RowProps {
  song: Song;
  plays: number;
  isCurrent: boolean;
  onPlay: (song: Song) => void;
}

/** 单独记住每一行：后面的一批批补上时，画过的不用重算 */
const ArtistRow = React.memo(function ArtistRow({ song, plays, isCurrent, onPlay }: RowProps) {
  const note = [formatArtist(song.artist), playsText(plays)].filter(Boolean).join("，");
  return (
    <SongRow
      song={song}
      title={song.title}
      note={note}
      cover={song.cover}
      meta={song.duration > 0 ? formatTime(song.duration) : undefined}
      current={isCurrent}
      onClick={() => onPlay(song)}
    />
  );
});

interface PosterPageProps {
  artist: string;
  onClose: () => void;
  onSearch: (name: string) => void;
}

function PosterPage({ artist, onClose, onSearch }: PosterPageProps) {
  const library = usePlaylistStore((state) => state.songs);
  const playQueue = useAudioStore((state) => state.playQueue);
  const playingId = usePlayerStore((state) => state.currentSong?.id);
  // 只在打开时读一次：看着的时候次数变了，海报也不重排
  const [history] = useState(peekListeningHistory);
  const playsOf = useCallback((id: string) => history[id]?.playCount ?? 0, [history]);

  const found = useMemo(() => songsOfArtist(artist, library, singersOf), [artist, library]);
  const songs = useKnownCovers(useMemo(() => sortByPlays(found, playsOf), [found, playsOf]));
  const covers = useMemo(() => coversOf(songs, playsOf, isRealCover), [songs, playsOf]);
  const plays = useMemo(
    () => songs.reduce((sum, song) => sum + playsOf(song.id), 0),
    [songs, playsOf]
  );
  const rowCount = useGradualCount(songs.length);
  const ink = useSpineInk({ covers: covers.slice(0, 1).map(({ cover }) => cover), title: artist });

  const play = useCallback(
    (song: Song) =>
      playQueue(
        songs,
        songs.findIndex(({ id }) => id === song.id)
      ),
    [playQueue, songs]
  );
  const [top] = songs;

  return (
    <div
      className={styles.page}
      style={covers.length > 0 ? (ink as React.CSSProperties) : PLAIN_INK}
    >
      <div className={styles.bar}>
        <span>歌手</span>
        <Word className={styles.close} title="关闭（Esc）" onClick={onClose}>
          关闭
        </Word>
      </div>
      <header className={styles.poster}>
        <div className={styles.head}>
          <Name text={artist} />
        </div>
        {covers.length > 0 ? (
          <Collage covers={covers} playingId={playingId} onPlay={play} />
        ) : (
          top && (
            <div className={styles.disc}>
              <EngravedDisc song={top} className="aspect-square w-full" />
            </div>
          )
        )}
      </header>

      {top ? (
        <>
          <p className={styles.facts}>
            曲库里 {songs.length} 首
            {plays > 0 && `，记录里放过 ${plays} 次，最常放《${top.title}》`}
          </p>
          <div className={styles.acts}>
            <button type="button" className={sheetStyles.solid} onClick={() => playQueue(songs, 0)}>
              播放全部
            </button>
            <Word
              onClick={() =>
                createPlaylistOf(artist, songs, `存成了歌单「${artist}」，${songs.length} 首`)
              }
            >
              存成歌单
            </Word>
            <Word onClick={() => onSearch(artist)}>在网上找更多</Word>
          </div>
          <div data-list>
            {songs.slice(0, rowCount).map((song) => (
              <ArtistRow
                key={song.id}
                song={song}
                plays={playsOf(song.id)}
                isCurrent={song.id === playingId}
                onPlay={play}
              />
            ))}
          </div>
        </>
      ) : (
        <EmptyNote
          art="record"
          title="曲库里还没有这位歌手的歌"
          hint="在网上找到想听的，或者导入自己的歌，这里就会拼出一张海报。"
        >
          <button type="button" className={sheetStyles.solid} onClick={() => onSearch(artist)}>
            在网上找
          </button>
        </EmptyNote>
      )}
    </div>
  );
}

export interface ArtistPosterProps {
  artist: string | null;
  isOpen: boolean;
  onClose: () => void;
  /** 去网上找这位歌手；要不要关掉这张由外面定 */
  onSearch: (name: string) => void;
}

/** 歌手页：一张用自己曲库里的封面拼成的海报，下面是这位歌手的歌 */
export function ArtistPoster({ artist, isOpen, onClose, onSearch }: ArtistPosterProps) {
  const name = artist?.trim() ?? "";
  return (
    <SideSheet
      isOpen={isOpen && name !== ""}
      title={name}
      width={SHEET_WIDTH}
      onClose={onClose}
      testId="artist-poster"
      // 「关闭」印在海报上，跟着页面一起
      header={<></>}
    >
      <div className={`${sheetStyles.body} ${styles.body}`}>
        <PosterPage key={name} artist={name} onClose={onClose} onSearch={onSearch} />
      </div>
    </SideSheet>
  );
}

export default ArtistPoster;
