"use client";

import React, { useMemo, useState } from "react";
import { formatArtist } from "@/lib/library/artistName";
import { AskFirst } from "@/components/paper/AskFirst";
import { Word } from "@/components/paper/SideSheet";
import { Waiting } from "@/components/paper/Waiting";
import { formatSearchDuration, getSearchSourceLabel } from "@/components/search/SearchResultsList";
import { useGradualCount } from "@/hooks/useGradualCount";
import { findDuplicates, qualityOf } from "@/lib/library/duplicates";
import { duplicateId, isKeptWhole } from "@/lib/library/healthReport";
import { songKey } from "@/lib/library/songSwaps";
import { isLocalSong } from "@/lib/search/onlineSearch";
import { changeLibrary } from "@/store/actions/libraryActions";
import { ignoreIssues, listAgain } from "@/store/actions/libraryHealthActions";
import { useLibraryHealthStore } from "@/store/libraryHealthStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { formatStorageBytes, useStorageAnalyticsStore } from "@/store/useStorageAnalyticsStore";
import type { Song } from "@/types/song";
import styles from "./Storage.module.css";

const FEW = 5;

/** 同一首歌有几份：每组选一份留下，看清楚了再拿掉 */
export function DuplicateSongs() {
  const songs = usePlaylistStore(selectSongs);
  const fileBytes = useStorageAnalyticsStore((state) => state.storageDetails.fileBytes);
  const isWaiting = useStorageAnalyticsStore(
    ({ lastUpdated, isAnalyzing }) => lastUpdated === 0 && isAnalyzing
  );
  const refresh = useStorageAnalyticsStore((state) => state.refreshAnalytics);
  const ignored = useLibraryHealthStore((state) => state.ignoredIssueIds);
  /** 每组改选了哪一份；没改过的留建议的那份 */
  const [choices, setChoices] = useState<ReadonlyMap<string, string>>(new Map());

  const [groups, keptWhole] = useMemo(() => {
    const marked = new Set(ignored);
    const all = findDuplicates(songs, (id) => fileBytes.get(id));
    return [
      all
        .filter((copies) => !isKeptWhole(copies, marked))
        .map((copies) => ({ id: copies.map(songKey).sort().join("|"), copies })),
      all.filter((copies) => isKeptWhole(copies, marked)),
    ];
  }, [songs, fileBytes, ignored]);
  const [isAll, setAll] = useState(false);
  const gradual = useGradualCount(isAll ? groups.length : FEW);
  const shown = Math.min(gradual, groups.length);
  const hidden = isAll ? 0 : groups.length - shown;
  const choose = (id: string, key: string) => setChoices((now) => new Map(now).set(id, key));

  const keptOf = ({ id, copies }: (typeof groups)[number]): Song =>
    copies.find((song) => songKey(song) === choices.get(id)) ?? copies[0];
  const idsOf = (copies: Song[]) => copies.map(({ id }) => duplicateId(id));
  const swaps = new Map<string, Song>();
  let bytes = 0;
  for (const group of groups) {
    const kept = keptOf(group);
    for (const song of group.copies) {
      if (song === kept) continue;
      swaps.set(songKey(song), kept);
      bytes += fileBytes.get(song.id) ?? 0;
    }
  }

  const describe = (song: Song) => {
    const size = fileBytes.get(song.id);
    const { kbps } = qualityOf(song, size);
    return [
      isLocalSong(song) ? "导入的文件" : getSearchSourceLabel(song.source),
      song.format?.toUpperCase(),
      kbps && `${kbps} kbps`,
      size && formatStorageBytes(size),
      formatSearchDuration(song.duration),
      song.album,
    ]
      .filter(Boolean)
      .join("，");
  };

  if (isWaiting) return <Waiting>正在看每个文件有多大</Waiting>;

  return (
    <section>
      <h2 className={styles.head}>
        {groups.length > 0 ? `${groups.length} 首歌有重复的` : "没有重复的歌"}
      </h2>
      <p className={styles.soft}>
        歌名和歌手一样、长度差不到 3 秒的算同一首。
        {groups.length > 0 && "已经选好音质最好的那份，可以改。"}
      </p>
      {groups.length > 0 && (
        <>
          <div className={styles.act}>
            <AskFirst
              solid
              label={`拿掉多出来的 ${swaps.size} 份`}
              disabled={swaps.size === 0}
              question={`会从曲库拿掉 ${swaps.size} 份${bytes > 0 ? `，腾出 ${formatStorageBytes(bytes)}` : ""}。歌单和喜欢的歌里用到的，换成留下的那份。电脑上的原文件不动。${hidden > 0 ? `下面还有 ${hidden} 首没展开看。` : ""}`}
              yes={`拿掉 ${swaps.size} 份`}
              onYes={() => {
                if (changeLibrary(swaps, `拿掉了 ${swaps.size} 份重复的`)) void refresh();
              }}
            />
          </div>
          <ul className={styles.groups}>
            {groups.slice(0, shown).map((group) => {
              const kept = keptOf(group);
              const { id, copies } = group;
              return (
                <li key={id}>
                  <div className={styles.groupHead}>
                    <b>{copies[0].title}</b>
                    <span>{formatArtist(copies[0].artist)}</span>
                    <Word
                      aria-label={`《${copies[0].title}》都留着`}
                      onClick={() =>
                        ignoreIssues(idsOf(copies), `《${copies[0].title}》都留着，不再列在这里`)
                      }
                    >
                      都留着
                    </Word>
                  </div>
                  <div role="radiogroup" aria-label={`《${copies[0].title}》留哪一份`}>
                    {copies.map((song) => (
                      <label key={songKey(song)} className={styles.copy}>
                        <input
                          type="radio"
                          name={id}
                          checked={song === kept}
                          onChange={() => choose(id, songKey(song))}
                        />
                        <span>{describe(song)}</span>
                        <em>{song === kept ? "留下" : "拿掉"}</em>
                      </label>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
          {hidden > 0 && (
            <div className={styles.act}>
              <Word onClick={() => setAll(true)}>再看其余 {hidden} 首</Word>
            </div>
          )}
        </>
      )}
      {keptWhole.length > 0 && (
        <div className={styles.act}>
          <Word onClick={() => listAgain(keptWhole.flatMap(idsOf))}>
            重新列出都留着的 {keptWhole.length} 首
          </Word>
        </div>
      )}
    </section>
  );
}
