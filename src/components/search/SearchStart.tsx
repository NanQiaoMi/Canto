"use client";

import React, { useMemo, useState } from "react";
import { EmptyArt } from "@/components/paper/EmptyArt";
import { Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { useKnownCovers } from "@/hooks/useMissingCovers";
import { hasPlayableAudioSource } from "@/lib/audio/playableAudioSource";
import { resolveHistoryPlaybackSong } from "@/lib/history/historyPlayback";
import { peekListeningHistory } from "@/lib/stats/listeningHistory";
import { longUnheard } from "@/lib/stats/longUnheard";
import { usePanelStore } from "@/store/panelStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore } from "@/store/queueStore";
import { useSearchStore } from "@/store/searchStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import type { Song } from "@/types/song";
import styles from "./SearchStart.module.css";

/** 最近放的摆几张，再多就去「听歌记录」里看 */
const RECENT_COUNT = 6;

interface SearchStartProps {
  onSearch: (words: string) => void;
  onPlay: (song: Song) => void;
  onClose: () => void;
}

interface SleeveProps {
  song: Song;
  cover: string | undefined;
  /** 歌名下面那行小字 */
  under: string;
  onPlay: (song: Song) => void;
  onSearch: (words: string) => void;
}

/** 一张封面。网上的歌记录里没有音频，点了就按歌名再搜一次 */
function Sleeve({ song, cover, under, onPlay, onSearch }: SleeveProps) {
  const canPlay = hasPlayableAudioSource(song);
  const hint = canPlay ? `播放《${song.title}》` : `搜《${song.title}》`;
  return (
    <button
      type="button"
      data-list-row
      aria-label={`${hint}，${formatArtist(song.artist)}`}
      title={hint}
      onClick={() => (canPlay ? onPlay(song) : onSearch(song.title))}
      className={styles.sleeve}
    >
      <span className={styles.cover}>
        <CoverImage
          src={cover?.trim()}
          alt=""
          size="md"
          sizes="(max-width: 759px) 30vw, 110px"
          className="object-cover"
        />
      </span>
      <b>{song.title}</b>
      <span>{canPlay ? under : "再搜一次"}</span>
    </button>
  );
}

/** 搜索刚打开、还没输入时：最近搜过的词、最近放的和很久没放的几张。只用真实记录，都没有就写怎么搜 */
export function SearchStart({ onSearch, onPlay, onClose }: SearchStartProps) {
  const terms = useSearchStore((state) => state.recentSearches);
  const removeTerm = useSearchStore((state) => state.removeRecentSearch);
  const clearTerms = useSearchStore((state) => state.clearRecentSearches);
  const openPanel = usePanelStore((state) => state.openPanel);
  const library = usePlaylistStore(selectSongs);
  const history = useKnownCovers(useQueueStore((state) => state.history));
  const recent = history.slice(0, RECENT_COUNT);
  const [openedAt] = useState(Date.now);
  const unheard = useMemo(
    () => {
      const shown = new Set(history.slice(0, RECENT_COUNT).map(({ id }) => id));
      const rest = library.filter(({ id }) => !shown.has(id));
      return longUnheard(rest, peekListeningHistory(), openedAt, RECENT_COUNT);
    },
    // history 一变就是又放了一首，记录也跟着变
    [library, history, openedAt]
  );

  if (terms.length === 0 && recent.length === 0 && unheard.length === 0) {
    return (
      <div className="py-6">
        <EmptyArt kind="lens" />
        <b className={sheetStyles.big}>写个歌名或歌手就行</b>
        <p className="mt-2 text-soft">
          曲库和开着的音源会一起找。搜过的词、放过的歌，以后会列在这里。
        </p>
      </div>
    );
  }

  return (
    <>
      {terms.length > 0 && (
        <section className={styles.part}>
          <div className={styles.head}>
            <h3 className={sheetStyles.group}>最近搜过</h3>
            <Word onClick={clearTerms}>清空记录</Word>
          </div>
          <div className={styles.terms}>
            {terms.map((term) => (
              <span key={term}>
                <Word className={styles.term} onClick={() => onSearch(term)}>
                  {term}
                </Word>
                <button
                  type="button"
                  aria-label={`移除搜索记录 ${term}`}
                  onClick={() => removeTerm(term)}
                  className={styles.remove}
                >
                  移除
                </button>
              </span>
            ))}
          </div>
        </section>
      )}

      {recent.length > 0 && (
        <section className={styles.part}>
          <div className={styles.head}>
            <h3 className={sheetStyles.group}>最近放的</h3>
            <Word
              onClick={() => {
                onClose();
                openPanel("listeningHistory");
              }}
            >
              全部记录
            </Word>
          </div>
          <div data-list-wall className={styles.wall}>
            {recent.map((record) => {
              const song = resolveHistoryPlaybackSong(record, library);
              return (
                <Sleeve
                  key={record.id}
                  song={song}
                  cover={record.cover}
                  under={formatArtist(record.artist)}
                  onPlay={onPlay}
                  onSearch={onSearch}
                />
              );
            })}
          </div>
        </section>
      )}

      {unheard.length > 0 && (
        <section className={styles.part}>
          <h3 className={sheetStyles.group}>很久没放的</h3>
          <div data-list-wall className={styles.wall}>
            {unheard.map(({ song, ago }) => (
              <Sleeve
                key={song.id}
                song={song}
                cover={song.cover}
                under={`${ago}没放`}
                onPlay={onPlay}
                onSearch={onSearch}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
