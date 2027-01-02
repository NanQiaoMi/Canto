"use client";

import React from "react";
import { albumBeside } from "@/lib/library/albumName";
import { formatArtist } from "@/lib/library/artistName";
import { Check, Download, Ellipsis, ListPlus, Pencil, Play, Trash2 } from "lucide-react";
import { Song } from "@/types/song";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { formatSearchDuration, getSearchSourceLabel } from "@/components/search/SearchResultsList";
import { isLocalSong } from "@/lib/search/onlineSearch";
import {
  openSongMenu,
  songMenuProps,
  type SongMenuItem,
  type SongMenuOptions,
} from "@/lib/songMenu/songMenu";
import styles from "../LibraryHub.module.css";

export interface LibrarySongRowProps {
  song: Song;
  index: number;
  isCurrent: boolean;
  onPlay: (index: number) => void;
  onQueueNext: (song: Song) => void;
  onEdit?: (song: Song) => void;
  onRemove?: (song: Song) => void;
  /** 在歌单里只是移出去，歌还在 */
  removeLabel?: string;
  /** 接在歌手后面的一句，比如「已下载」 */
  note?: string;
  /** 正在挑歌：点歌名是选上，不是播放。不传就不在挑 */
  isPicked?: boolean;
  /** 按住 Shift 点是选中间一段 */
  onPick?: (song: Song, isRange: boolean) => void;
  onDownload?: (song: Song) => void;
  /** 菜单里这一处才有的几项 */
  moreItems?: (song: Song) => SongMenuItem[];
}

/** 单独记住每一行：后面的行一批批补上时，画过的不用重算 */
export const LibrarySongRow = React.memo(function LibrarySongRow({
  song,
  index,
  isCurrent,
  onPlay,
  onQueueNext,
  onEdit,
  onRemove,
  removeLabel = "删除",
  note,
  isPicked,
  onPick,
  onDownload,
  moreItems,
}: LibrarySongRowProps) {
  const isPicking = isPicked !== undefined;
  const after: SongMenuItem[] = [...(moreItems?.(song) ?? [])];
  if (onEdit) after.push({ label: "编辑", run: () => onEdit(song) });
  if (onDownload) after.push({ label: "下载到本机", run: () => onDownload(song) });
  if (onRemove) after.push({ label: removeLabel, run: () => onRemove(song) });
  const menu: SongMenuOptions = { after };
  return (
    <div
      data-library-song-id={song.id}
      data-list-row
      data-picked={isPicked || undefined}
      {...songMenuProps(song, menu)}
      aria-current={isCurrent ? "true" : undefined}
      className={styles.row}
    >
      <div className="relative aspect-square w-full overflow-hidden bg-sheet">
        <CoverImage src={song.cover} alt="" fill size="sm" sizes="52px" className="object-cover" />
        {isPicking && (
          <span className={styles.pick} aria-hidden="true">
            {isPicked && <Check className="h-6 w-6" strokeWidth={3} />}
          </span>
        )}
      </div>
      <div className="min-w-0">
        <button
          type="button"
          data-row-main
          aria-pressed={isPicked}
          onClick={(event) => (isPicking ? onPick?.(song, event.shiftKey) : onPlay(index))}
          className={`${styles.name} ${isPicking ? styles.wholeRow : ""}`}
        >
          <span className="word-line">{song.title}</span>
        </button>
        <p className={styles.soft}>
          {formatArtist(song.artist)}
          {!isLocalSong(song) && `（${getSearchSourceLabel(song.source)}）`}
          {note && `，${note}`}
        </p>
      </div>
      <span className={`${styles.soft} ${styles.album}`}>{albumBeside(song)}</span>
      <span className={`${styles.soft} ${styles.time}`}>{formatSearchDuration(song.duration)}</span>
      {!isPicking && (
        <>
          <button
            type="button"
            onClick={(event) => openSongMenu(event, song, menu)}
            className={`${styles.action} ${styles.more}`}
            aria-label={`更多 ${song.title}`}
            aria-haspopup="menu"
          >
            <Ellipsis className="h-5 w-5" />
          </button>
          <div className={`flex ${styles.actions}`}>
            <button
              type="button"
              onClick={() => onPlay(index)}
              className={styles.action}
              aria-label={`播放 ${song.title}`}
              title="播放"
            >
              <Play className="h-4 w-4 fill-current" />
            </button>
            <button
              type="button"
              onClick={() => onQueueNext(song)}
              className={styles.action}
              aria-label={`下一首播放 ${song.title}`}
              title="下一首"
            >
              <ListPlus className="h-4 w-4" />
            </button>
            {onDownload && (
              <button
                type="button"
                onClick={() => onDownload(song)}
                className={styles.action}
                aria-label={`下载 ${song.title}`}
                title="下载到本机"
              >
                <Download className="h-4 w-4" />
              </button>
            )}
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(song)}
                className={styles.action}
                aria-label={`编辑 ${song.title}`}
                title="编辑"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
            {onRemove && (
              <button
                type="button"
                onClick={() => onRemove(song)}
                className={styles.action}
                aria-label={`${removeLabel} ${song.title}`}
                title={removeLabel}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
});
