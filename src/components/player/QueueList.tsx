"use client";

import React, { memo, useCallback } from "react";
import { albumBeside } from "@/lib/library/albumName";
import { SongRow, Word, formatArtist } from "@/components/paper/SideSheet";
import type { VirtualListHandle } from "@/components/shared/Glass/VirtualList";
import { featureFlags } from "@/lib/perf/featureFlags";
import type { Song } from "@/types/song";
import { formatTime } from "@/utils/formatTime";
import { DragList } from "./DragList";

/** 和 SideSheet 里歌曲行的高度一致 */
const QUEUE_ROW_HEIGHT = 70;

export interface QueueEntry {
  /** 挪动前后不变：歌的 id 加上它是第几次出现 */
  key: string;
  song: Song;
  originalIndex: number;
}

interface RowActions {
  onPlay: (index: number) => void;
  onRemove: (index: number) => void;
  onMoveNext: (index: number) => void;
  onMoveLast: (index: number) => void;
}

const noteOf = (song: Song) =>
  albumBeside(song)
    ? `${formatArtist(song.artist)}，《${albumBeside(song)}》`
    : formatArtist(song.artist);

/** 单独 memo：滚动和拖动时只画变了的几行 */
const QueueRow = memo(function QueueRow({
  song,
  index,
  isCurrent,
  onPlay,
  onRemove,
  onMoveNext,
  onMoveLast,
}: RowActions & { song: Song; index: number; isCurrent: boolean }) {
  return (
    <SongRow
      song={song}
      menu={{
        playNext: isCurrent ? null : () => onMoveNext(index),
        playLast: isCurrent ? null : () => onMoveLast(index),
        after: [{ label: "移除", run: () => onRemove(index) }],
      }}
      data-queue-index={index}
      aria-current={isCurrent ? "true" : undefined}
      onClick={() => onPlay(index)}
      number={index + 1}
      title={song.title}
      note={noteOf(song)}
      cover={song.cover}
      meta={formatTime(song.duration || 0)}
      tools={
        <>
          {!isCurrent && <Word onClick={() => onMoveNext(index)}>下一首放</Word>}
          <Word aria-label={`移除 ${song.title}`} onClick={() => onRemove(index)}>
            移除
          </Word>
        </>
      }
    />
  );
});
QueueRow.displayName = "QueueRow";

interface QueueListProps extends RowActions {
  rows: QueueEntry[];
  /** 正在放的那首在整个列表里的位置 */
  nowIndex: number;
  initialIndex: number;
  handleRef: React.Ref<VirtualListHandle>;
  /** 筛选时只看得到一部分，不能排序 */
  canReorder: boolean;
  onReorder: (from: number, to: number) => void;
}

const rowKey = (item: QueueEntry) => item.key;

/** 「接着放」的歌曲列表：能拖动排序 */
export function QueueList({
  rows,
  nowIndex,
  initialIndex,
  handleRef,
  canReorder,
  onPlay,
  onRemove,
  onMoveNext,
  onMoveLast,
  onReorder,
}: QueueListProps) {
  const handleMove = useCallback(
    (from: number, to: number) => onReorder(rows[from].originalIndex, rows[to].originalIndex),
    [rows, onReorder]
  );
  const sayMoved = useCallback(
    (item: QueueEntry, to: number) => `${item.song.title}，移到第 ${rows[to].originalIndex + 1} 首`,
    [rows]
  );
  const renderRow = (item: QueueEntry) => (
    <QueueRow
      song={item.song}
      index={item.originalIndex}
      isCurrent={item.originalIndex === nowIndex}
      onPlay={onPlay}
      onRemove={onRemove}
      onMoveNext={onMoveNext}
      onMoveLast={onMoveLast}
    />
  );

  if (!featureFlags.virtualListQueue) {
    return rows.map((item) => <React.Fragment key={item.key}>{renderRow(item)}</React.Fragment>);
  }

  return (
    <DragList
      rows={rows}
      rowHeight={QUEUE_ROW_HEIGHT}
      keyOf={rowKey}
      initialIndex={initialIndex}
      handleRef={handleRef}
      canReorder={canReorder}
      onMove={handleMove}
      sayMoved={sayMoved}
      renderRow={renderRow}
      renderLifted={(item) => (
        <SongRow
          title={item.song.title}
          note={noteOf(item.song)}
          cover={item.song.cover}
          number={item.originalIndex + 1}
          meta={formatTime(item.song.duration || 0)}
        />
      )}
    />
  );
}
