"use client";

import React from "react";
import { formatArtist } from "@/lib/library/artistName";
import { AskFirst } from "@/components/paper/AskFirst";
import { Word } from "@/components/paper/SideSheet";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { useGradualCount } from "@/hooks/useGradualCount";
import { canCache, savingAll, useOfflineCache } from "@/hooks/useOfflineCache";
import { isLocalSong } from "@/lib/search/onlineSearch";
import { showToast } from "@/store/actions/uiActions";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { formatStorageBytes, useStorageAnalyticsStore } from "@/store/useStorageAnalyticsStore";
import type { Song } from "@/types/song";
import styles from "./Storage.module.css";

/** 曲库里网上的歌存到这台设备：一首一首存，或者一次全存 */
export function SavedOnlineSongs() {
  const songs = usePlaylistStore(selectSongs);
  const measure = useStorageAnalyticsStore((state) => state.refreshAnalytics);
  const {
    isCaching,
    cacheSong,
    removeCachedSong,
    isSongCached,
    getCacheStats,
    clearAllCache,
    cacheAllSongs,
  } = useOfflineCache();
  const progress = savingAll.use();
  // 存过的就算现在没有地址也要列出来，不然想删都找不到
  const listed = songs.filter((song) => canCache(song) || isSongCached(song.id));
  const shown = useGradualCount(listed.length);
  const { totalCached, totalSize } = getCacheStats();
  const left = listed.filter(({ id }) => !isSongCached(id)).length;
  /** 放的时候才取得到地址，这里存不了 */
  const later = songs.filter(
    (song) => !isLocalSong(song) && !canCache(song) && !isSongCached(song.id)
  ).length;
  const laterNote =
    later > 0 && `有 ${later} 首放的时候才取得到地址，在那首歌的「更多」里选「下载到本机」。`;

  const save = async (song: Song) => {
    if (await cacheSong(song)) void measure();
    else showToast(`《${song.title}》没存下来，看看网络，或者换个音源再试`, "error");
  };
  const saveAll = async () => {
    const { success, failed } = await cacheAllSongs();
    void measure();
    if (failed === 0) showToast(`${success} 首都存下来了`, "success");
    else
      showToast(
        `${success > 0 ? `存下了 ${success} 首，` : ""}${failed} 首没存成，看看网络再试`,
        "error"
      );
  };
  const remove = async (song: Song) => {
    if (await removeCachedSong(song.id)) {
      void measure();
      showToast(`《${song.title}》从这台设备上删掉了，曲库里还在`, "success");
    } else showToast("没删掉，再试一次", "error");
  };
  const clear = async () => {
    const isDone = await clearAllCache();
    void measure();
    if (isDone) showToast(`删掉了 ${totalCached} 首，曲库里还在`, "success");
    else showToast("没删干净，再试一次", "error");
  };

  return (
    <section className={styles.block}>
      <h2 className={styles.head}>曲库里网上的歌</h2>
      <p className={styles.soft}>
        {listed.length > 0
          ? `${listed.length} 首，存到这台设备的有 ${totalCached} 首${totalCached > 0 ? `，占 ${formatStorageBytes(totalSize)}` : ""}。存下以后没有网也能放。`
          : later === 0 && "现在一首也没有，曲库里的歌都是导入的，本来就在这台设备上。"}
        {laterNote}
      </p>
      {listed.length > 0 && (
        <>
          <div className={styles.act}>
            {progress ? (
              <p role="status">
                正在存第 {progress.done + 1} 首，共 {progress.total} 首
              </p>
            ) : (
              left > 0 && <Word onClick={() => void saveAll()}>把其余 {left} 首都存下</Word>
            )}
            {totalCached > 0 && !progress && (
              <AskFirst
                label="清空存下的"
                question={`从这台设备删掉 ${totalCached} 首，腾出 ${formatStorageBytes(totalSize)}。曲库里还在，导入的歌不动，有网时照样能放。`}
                yes={`删掉 ${totalCached} 首`}
                onYes={() => void clear()}
              />
            )}
          </div>
          <ul>
            {listed.slice(0, shown).map((song) => {
              const isSaved = isSongCached(song.id);
              const isGoing = isCaching === song.id;
              return (
                <li key={`${song.source}/${song.id}`} className={styles.bad}>
                  <span className={styles.cover}>
                    <CoverImage
                      src={song.cover}
                      alt=""
                      fill
                      size="sm"
                      sizes="52px"
                      className="object-cover"
                    />
                  </span>
                  <div>
                    <b title={song.title}>{song.title}</b>
                    <p>
                      {formatArtist(song.artist)}
                      {isSaved && "，存在这台设备上"}
                    </p>
                  </div>
                  <span className={styles.words}>
                    {isSaved ? (
                      <Word
                        aria-label={`从设备上删掉《${song.title}》`}
                        disabled={progress !== null}
                        onClick={() => void remove(song)}
                      >
                        从设备上删掉
                      </Word>
                    ) : (
                      <Word
                        aria-label={`存下《${song.title}》`}
                        disabled={isGoing || progress !== null}
                        onClick={() => void save(song)}
                      >
                        {isGoing ? "正在存" : "存下"}
                      </Word>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
