"use client";

import React, { memo, useCallback, useMemo, useRef, useState } from "react";
import { SongRow, Word, formatArtist } from "@/components/paper/SideSheet";
import { VirtualList, type VirtualListHandle } from "@/components/shared/Glass/VirtualList";
import { useRowDrag } from "@/hooks/useRowDrag";
import { featureFlags } from "@/lib/perf/featureFlags";
import type { Song } from "@/types/song";
import { formatTime } from "@/utils/formatTime";
import styles from "./QueuePanel.module.css";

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
  song.album ? `${formatArtist(song.artist)}，《${song.album}》` : formatArtist(song.artist);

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

/** 「接着放」的歌曲列表：能拖动排序（hooks/useRowDrag.ts） */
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
  const boxRef = useRef<HTMLDivElement>(null);
  const liftedRef = useRef<HTMLDivElement>(null);
  const [said, setSaid] = useState("");
  const keys = useMemo(() => rows.map(rowKey), [rows]);

  const handleMove = useCallback(
    (from: number, to: number) => {
      const target = rows[to].originalIndex;
      onReorder(rows[from].originalIndex, target);
      setSaid(`${rows[from].song.title}，移到第 ${target + 1} 首`);
    },
    [rows, onReorder]
  );
  const drag = useRowDrag({
    boxRef,
    liftedRef,
    rowHeight: QUEUE_ROW_HEIGHT,
    keys,
    isEnabled: canReorder && featureFlags.virtualListQueue,
    onMove: handleMove,
  });

  const shiftOf = (index: number) => {
    if (!drag || index === drag.from) return 0;
    if (index > drag.from && index <= drag.to) return -QUEUE_ROW_HEIGHT;
    if (index < drag.from && index >= drag.to) return QUEUE_ROW_HEIGHT;
    return 0;
  };
  const renderRow = (item: QueueEntry, index: number) => {
    const shift = shiftOf(index);
    return (
      <div
        className={styles.slot}
        data-lifted={drag?.from === index || undefined}
        style={shift ? { transform: `translateY(${shift}px)` } : undefined}
      >
        <QueueRow
          song={item.song}
          index={item.originalIndex}
          isCurrent={item.originalIndex === nowIndex}
          onPlay={onPlay}
          onRemove={onRemove}
          onMoveNext={onMoveNext}
          onMoveLast={onMoveLast}
        />
      </div>
    );
  };

  if (!featureFlags.virtualListQueue) {
    return rows.map((item, index) => (
      <React.Fragment key={item.key}>{renderRow(item, index)}</React.Fragment>
    ));
  }

  const lifted = drag ? rows[drag.from] : undefined;
  return (
    <div
      ref={boxRef}
      className={styles.list}
      data-reorder={canReorder || undefined}
      data-dragging={drag ? "" : undefined}
    >
      <VirtualList
        items={rows}
        itemHeight={QUEUE_ROW_HEIGHT}
        initialIndex={initialIndex}
        handleRef={handleRef}
        getItemKey={rowKey}
        className={`custom-scrollbar ${styles.scroll}`}
        renderItem={renderRow}
      />
      <div ref={liftedRef} className={styles.lifted} hidden={!lifted} aria-hidden="true">
        {lifted && (
          <SongRow
            title={lifted.song.title}
            note={noteOf(lifted.song)}
            cover={lifted.song.cover}
            number={lifted.originalIndex + 1}
            meta={formatTime(lifted.song.duration || 0)}
          />
        )}
      </div>
      <span role="status" className="sr-only">
        {said}
      </span>
    </div>
  );
}
