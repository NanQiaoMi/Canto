"use client";

import React, { useMemo } from "react";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { deleteMixWithUndo } from "@/store/actions/mixPlaylistActions";
import { useAudioStore } from "@/store/audioStore";
import { usePlaylistGroupStore } from "@/store/playlistGroupStore";
import styles from "../LibraryHub.module.css";

export const SavedMixPlaylistsSection: React.FC = () => {
  const groups = usePlaylistGroupStore((state) => state.groups);
  const playQueue = useAudioStore((state) => state.playQueue);
  const mixes = useMemo(() => groups.filter((group) => group.type === "custom"), [groups]);

  if (mixes.length === 0) return null;

  return (
    <section data-testid="saved-mix-playlists" aria-labelledby="saved-mix-heading">
      <h2 id="saved-mix-heading" className="mb-3 text-title font-bold text-ink">
        混音歌单
      </h2>
      <ul>
        {mixes.map(({ id, name, songs }) => {
          const play = () => playQueue(songs, 0);
          const hasSongs = songs.length > 0;
          return (
            // 窄屏把「播放、删除」放到第二行，歌名才有地方
            <li
              key={id}
              data-list-row
              className="grid grid-cols-[56px_minmax(0,1fr)] items-start gap-x-4 gap-y-1 border-t border-line py-2.5 text-subhead sm:grid-cols-[56px_minmax(0,1fr)_auto] sm:items-center"
            >
              <div className="relative h-14 w-14 overflow-hidden bg-sheet">
                <CoverImage
                  src={songs[0]?.cover}
                  alt=""
                  fill
                  size="sm"
                  sizes="56px"
                  className="object-cover"
                />
              </div>
              <div className="min-w-0">
                {hasSongs ? (
                  <button type="button" data-row-main onClick={play} className={styles.name}>
                    <span className="word-line">{name}</span>
                  </button>
                ) : (
                  <p className={styles.name}>{name}</p>
                )}
                <p className="flex gap-3 text-soft">
                  {hasSongs ? (
                    <>
                      <span className="shrink-0 tabular-nums">{songs.length} 首</span>
                      <span className="truncate">
                        {songs
                          .slice(0, 3)
                          .map((song) => song.title)
                          .join("、")}
                      </span>
                    </>
                  ) : (
                    "还没有歌"
                  )}
                </p>
              </div>
              <div className="col-start-2 flex gap-5 sm:col-start-auto">
                {hasSongs && (
                  <button
                    type="button"
                    onClick={play}
                    className="word-line font-bold"
                    aria-label={`播放 ${name}`}
                  >
                    播放
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => deleteMixWithUndo({ id })}
                  className="word-line text-soft hover:text-ink"
                  aria-label={`删除 ${name}`}
                >
                  删除
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
