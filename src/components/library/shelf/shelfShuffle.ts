import { Component } from "react";

const MOVE = { duration: 520, easing: "cubic-bezier(0.3, 0.7, 0.1, 1)" };
/** 从左到右一张张出发，最后一张最多晚这么久 */
const LAST_START_MS = 160;

interface Spot {
  left: number;
  top: number;
}

const recordsIn = (root: HTMLElement) => [
  ...root.querySelectorAll<HTMLElement>("[data-shelves] [data-record]"),
];
const isOnScreen = ({ top, left }: Spot, height: number) =>
  top + height > 0 && top < window.innerHeight && left > -200 && left < window.innerWidth + 200;

/** 换排法前记下每张在哪；排好以后调用返回的函数，书脊自己走过去。不用动画时是 null */
export function prepareShuffle(root: HTMLElement | null): (() => void) | null {
  const shelves = root?.querySelector<HTMLElement>("[data-shelves]");
  if (
    !root ||
    !shelves ||
    typeof shelves.animate !== "function" ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
    // 书脊还在推进来，别叠在一起动
    root.querySelector("[data-arriving]")
  ) {
    return null;
  }
  const were = new Map<string, Spot>();
  for (const record of recordsIn(root)) {
    const { left, top } = record.getBoundingClientRect();
    were.set(record.dataset.record!, { left, top });
  }
  return () => {
    // 先全部量完再动，量一张动一张会来回重排
    const moves = recordsIn(root).flatMap((record) => {
      const { left, top, height } = record.getBoundingClientRect();
      const was = were.get(record.dataset.record!);
      if (!isOnScreen({ left, top }, height) && !(was && isOnScreen(was, height))) return [];
      return [{ record, left, x: was ? was.left - left : 0, y: was ? was.top - top : 0, was }];
    });
    if (moves.length === 0) return;
    // 走到另一层要穿过架子的边，这会儿不裁
    shelves.dataset.shuffling = "";
    const last = Math.max(...moves.map(({ left }) => left), 1);
    const running = moves.map(({ record, left, x, y, was }) =>
      record.animate(
        was
          ? [{ translate: `${x}px ${y}px` }, { translate: "0px 0px" }]
          : [{ opacity: 0 }, { opacity: 1 }],
        {
          ...MOVE,
          delay: (Math.max(0, left) / last) * LAST_START_MS,
          fill: "backwards",
        }
      )
    );
    void Promise.allSettled(running.map(({ finished }) => finished)).then(() => {
      delete shelves.dataset.shuffling;
    });
  };
}

interface ShelfShuffleProps {
  /** 书脊现在按什么排；它一变就走位 */
  order: string;
  rootRef: React.RefObject<HTMLElement | null>;
}

/** 不画东西，只在换排法的前一刻记下书脊的位置。只有类组件能在界面改动之前看一眼 */
export class ShelfShuffle extends Component<ShelfShuffleProps> {
  getSnapshotBeforeUpdate(before: ShelfShuffleProps) {
    const { order, rootRef } = this.props;
    return before.order === order ? null : prepareShuffle(rootRef.current);
  }
  componentDidUpdate(_props: ShelfShuffleProps, _state: unknown, run: (() => void) | null) {
    run?.();
  }
  render() {
    return null;
  }
}
