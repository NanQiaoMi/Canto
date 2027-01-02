import React from "react";
import { formatArtist } from "@/lib/library/artistName";
import { EngravedDisc } from "@/components/paper/EngravedDisc";
import { songMenuProps } from "@/lib/songMenu/songMenu";
import type { Song } from "@/types/song";
import styles from "./RecordWall.module.css";

interface RecordWallProps {
  songs: Song[];
  currentSongId?: string;
  onPlay: (index: number) => void;
}

/** 曲库的另一种看法：每首歌一张印着自己颜色的唱片，点一下就放 */
export function RecordWall({ songs, currentSongId, onPlay }: RecordWallProps) {
  return (
    <ul data-list-wall className={styles.wall}>
      {songs.map((song, index) => (
        <li key={song.id}>
          <button
            type="button"
            {...songMenuProps(song)}
            data-list-row
            data-row-main
            aria-label={`播放 ${song.title}`}
            aria-current={song.id === currentSongId ? "true" : undefined}
            title={`${song.title}，${formatArtist(song.artist)}`}
            onClick={() => onPlay(index)}
            className={styles.record}
          >
            <EngravedDisc song={song} lazy className={styles.disc} />
            <span className={styles.name}>{song.title}</span>
            <span className={styles.who}>{formatArtist(song.artist)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
