"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import { VirtualList, type VirtualListHandle } from "@/components/shared/Glass/VirtualList";
import { useRowDrag } from "@/hooks/useRowDrag";
import styles from "./QueuePanel.module.css";

interface DragListProps<T> {
  rows: T[];
  rowHeight: number;
  /** 挪动前后不变 */
  keyOf: (item: T) => string;
  canReorder: boolean;
  onMove: (from: number, to: number) => void;
  /** 挪完念给读屏听的一句 */
  sayMoved: (item: T, to: number) => string;
  renderRow: (item: T, index: number) => React.ReactNode;
  /** 拿在手里的那一行 */
  renderLifted: (item: T) => React.ReactNode;
  initialIndex?: number;
  handleRef?: React.Ref<VirtualListHandle>;
}

/** 能拖动排序的长列表：鼠标按住拖，手指长按再拖，键盘 Alt 加上下键 */
export function DragList<T>({
  rows,
  rowHeight,
  keyOf,
  canReorder,
  onMove,
  sayMoved,
  renderRow,
  renderLifted,
  initialIndex,
  handleRef,
}: DragListProps<T>) {
  const boxRef = useRef<HTMLDivElement>(null);
  const liftedRef = useRef<HTMLDivElement>(null);
  const [said, setSaid] = useState("");
  const keys = useMemo(() => rows.map(keyOf), [rows, keyOf]);
  const handleMove = useCallback(
    (from: number, to: number) => {
      onMove(from, to);
      setSaid(sayMoved(rows[from], to));
    },
    [rows, onMove, sayMoved]
  );
  const drag = useRowDrag({
    boxRef,
    liftedRef,
    rowHeight,
    keys,
    isEnabled: canReorder,
    onMove: handleMove,
  });

  const shiftOf = (index: number) => {
    if (!drag || index === drag.from) return 0;
    if (index > drag.from && index <= drag.to) return -rowHeight;
    if (index < drag.from && index >= drag.to) return rowHeight;
    return 0;
  };
  const lifted = drag ? rows[drag.from] : undefined;
  return (
    <div
      ref={boxRef}
      className={styles.list}
      data-reorder={canReorder || undefined}
      data-dragging={drag ? "" : undefined}
      data-takes-escape={drag ? "drag" : undefined}
    >
      <VirtualList
        items={rows}
        itemHeight={rowHeight}
        initialIndex={initialIndex}
        handleRef={handleRef}
        getItemKey={keyOf}
        className={`custom-scrollbar ${styles.scroll}`}
        renderItem={(item, index) => {
          const shift = shiftOf(index);
          return (
            <div
              className={styles.slot}
              data-lifted={drag?.from === index || undefined}
              style={shift ? { transform: `translateY(${shift}px)` } : undefined}
            >
              {renderRow(item, index)}
            </div>
          );
        }}
      />
      <div ref={liftedRef} className={styles.lifted} hidden={!lifted} aria-hidden="true">
        {lifted && renderLifted(lifted)}
      </div>
      <span role="status" className="sr-only">
        {said}
      </span>
    </div>
  );
}
