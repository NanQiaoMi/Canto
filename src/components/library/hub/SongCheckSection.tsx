"use client";

import React, { useMemo, useState } from "react";
import { formatArtist } from "@/lib/library/artistName";
import { ProgressLine, SwitchRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { formatSearchDuration, getSearchSourceLabel } from "@/components/search/SearchResultsList";
import { useGradualCount } from "@/hooks/useGradualCount";
import { isLocalSong } from "@/lib/search/onlineSearch";
import {
  dropBadSong,
  songCheck,
  songsToCheck,
  startSongCheck,
  stopSongCheck,
  swapBadSongs,
  type BadSong,
} from "@/store/actions/songCheckActions";
import { useAudioStore } from "@/store/audioStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { useFavoritesStore } from "@/store/favoritesStore";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import type { Song } from "@/types/song";
import styles from "./Storage.module.css";

const sourceOf = (song: Song) =>
  isLocalSong(song) ? "导入的文件" : getSearchSourceLabel(song.source);

function BadRow({ bad }: { bad: BadSong }) {
  const playSong = useAudioStore((state) => state.playSong);
  const { song, places, found } = bad;
  return (
    <li className={styles.bad}>
      <span className={styles.cover}>
        <CoverImage src={song.cover} alt="" fill size="sm" sizes="52px" className="object-cover" />
      </span>
      <div>
        <b title={song.title}>{song.title}</b>
        <p>
          {formatArtist(song.artist)}，
          {isLocalSong(song) ? "文件找不到了" : `${sourceOf(song)}放不了`}，在
          {places.join("、")}
        </p>
      </div>
      <span className={styles.words}>
        <Word aria-label={`拿掉《${song.title}》`} onClick={() => dropBadSong(bad)}>
          拿掉
        </Word>
      </span>
      <div className={styles.found}>
        {found ? (
          <>
            <p>
              能放的：{found.title}，{formatArtist(found.artist)}，{sourceOf(found)}，
              {formatSearchDuration(found.duration)}
            </p>
            <span className={styles.words}>
              <Word aria-label={`听听找到的《${found.title}》`} onClick={() => playSong(found)}>
                听听
              </Word>
              <Word
                aria-label={`把《${song.title}》换成找到的这首`}
                onClick={() => swapBadSongs([bad])}
              >
                换成这首
              </Word>
            </span>
          </>
        ) : (
          <p>{found === null ? "没找到能放的" : "正在找别的来源"}</p>
        )}
      </div>
    </li>
  );
}

/** 真的逐首去取一次链接、读一点内容。找到能放的只列出来，点了才换 */
export function SongCheckSection() {
  const { state, done, total, bad } = songCheck.use();
  const songs = usePlaylistStore(selectSongs);
  const favorites = useFavoritesStore((store) => store.favorites);
  const records = useOfflineDownloadStore((store) => store.offlineRecords);
  const [withFiles, setWithFiles] = useState(false);
  const count = useMemo(
    () => songsToCheck(withFiles).length,
    // 数的时候从各处现取，这几样变了就重数
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [withFiles, songs, favorites, records]
  );
  const shown = useGradualCount(bad.length);
  const ready = bad.filter(({ found }) => found);
  const isRunning = state === "running";

  return (
    <section className={styles.block}>
      <h2 className={styles.head}>看看哪些歌放不了</h2>
      <p className={styles.soft}>
        曲库、歌单和喜欢的歌里来自网上的，一首首真的去取一次。同时最多试 3
        首，歌多时要等一会儿，可以先去做别的。
      </p>
      <SwitchRow
        label="也看看导入的文件还在不在"
        checked={withFiles}
        disabled={isRunning}
        onChange={setWithFiles}
      />
      {isRunning ? (
        <>
          <ProgressLine
            label={`试了 ${done} 首，共 ${total} 首${bad.length > 0 ? `，${bad.length} 首放不了` : ""}`}
            percent={total > 0 ? (done / total) * 100 : 0}
          />
          <div className={styles.act}>
            <Word onClick={stopSongCheck}>停下</Word>
          </div>
        </>
      ) : (
        <div className={styles.act}>
          <button
            type="button"
            className={sheetStyles.solid}
            disabled={count === 0}
            onClick={() => void startSongCheck(withFiles)}
          >
            {state === "idle" ? `试一遍这 ${count} 首` : `重新试这 ${count} 首`}
          </button>
          {count === 0 && (
            <span className={styles.soft}>没有要试的，曲库里都是导入或下载好的歌</span>
          )}
          {state !== "idle" && (
            <span role="status">
              {state === "stopped" && "停在一半。"}试了 {done} 首，
              {bad.length > 0 ? `${bad.length} 首放不了` : done > 0 ? "都能放" : "还没有结果"}
            </span>
          )}
        </div>
      )}
      {ready.length > 1 && (
        <div className={styles.act}>
          <Word onClick={() => swapBadSongs(ready)}>{ready.length} 首找到了能放的，一起换</Word>
        </div>
      )}
      <ul>
        {bad.slice(0, shown).map((item) => (
          <BadRow key={item.key} bad={item} />
        ))}
      </ul>
    </section>
  );
}
