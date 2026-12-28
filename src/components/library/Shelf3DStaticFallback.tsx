"use client";

import { useState } from "react";
import { Music2 } from "lucide-react";

export interface Shelf3DStaticFallbackItem {
  id: string;
  title: string;
  covers: string[];
}

export interface Shelf3DStaticFallbackProps {
  items: Shelf3DStaticFallbackItem[];
  activeIndex: number;
  /** 选中那张的边长（像素） */
  size: number;
  onSelect: (index: number) => void;
  /** 点中间那张：打开曲目列表 */
  onOpen: () => void;
}

function CoverArtwork({ covers }: { covers: string[] }) {
  const [failed, setFailed] = useState<string[]>([]);
  const usable = covers.filter((cover) => !failed.includes(cover));
  const shown = usable.length === 4 ? usable : usable.slice(0, 1);

  return (
    <span
      className={`grid aspect-square w-full place-items-center overflow-hidden bg-surface-content ${
        shown.length === 4 ? "grid-cols-2" : ""
      }`}
    >
      {shown.length === 0 ? (
        <Music2 aria-hidden="true" className="h-10 w-10 text-fg-tertiary" />
      ) : (
        shown.map((cover) => (
          <img
            key={cover}
            alt=""
            className="aspect-square w-full object-cover"
            onError={() => setFailed((prev) => [...prev, cover])}
            src={cover}
          />
        ))
      )}
    </span>
  );
}

/** 不能用 3D 时的唱片架：只负责封面，名字和按钮由外层统一显示 */
export default function Shelf3DStaticFallback({
  items,
  activeIndex,
  size,
  onSelect,
  onOpen,
}: Shelf3DStaticFallbackProps) {
  return (
    <div aria-label="唱片架" role="list" className="relative h-full w-full overflow-hidden">
      {items
        .map((item, index) => ({ item, index, offset: index - activeIndex }))
        .filter(({ offset }) => Math.abs(offset) <= 2)
        .map(({ item, index, offset }) => {
          const distance = Math.abs(offset);
          const active = offset === 0;
          const x = Math.sign(offset) * size * (distance === 0 ? 0 : 0.42 + distance * 0.5);
          return (
            <div
              key={item.id}
              role="listitem"
              className="absolute left-1/2 top-1/2 transition-transform duration-300"
              style={{
                width: size,
                transform: `translate(-50%, -50%) translateX(${x}px) scale(${1 - distance * 0.2})`,
                zIndex: 10 - distance,
              }}
            >
              <button
                type="button"
                aria-label={active ? `打开${item.title}的曲目` : `选择${item.title}`}
                aria-current={active ? "true" : undefined}
                onClick={() => (active ? onOpen() : onSelect(index))}
                className="block w-full border border-line shadow-stage focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60"
                style={{ filter: `brightness(${1 - distance * 0.32})` }}
              >
                <CoverArtwork covers={item.covers} />
              </button>
            </div>
          );
        })}
    </div>
  );
}
