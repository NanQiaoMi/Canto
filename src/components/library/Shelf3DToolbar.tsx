"use client";

import React from "react";
import { GalleryHorizontalEnd, Layers, Search, X } from "lucide-react";
import { Button } from "@/components/ui/base";
import { BROWSE_OPTIONS, type ShelfBrowseType } from "./shelf3dItems";

interface Shelf3DToolbarProps {
  displayMode: "stage" | "side";
  browseType: ShelfBrowseType;
  query: string;
  onToggleMode: () => void;
  onBrowseTypeChange: (type: ShelfBrowseType) => void;
  onQueryChange: (query: string) => void;
  onClose: () => void;
}

/** 唱片架顶栏：宽屏一行，窄屏分类单独占一行，任何宽度都不出现滚动条 */
export function Shelf3DToolbar({
  displayMode,
  browseType,
  query,
  onToggleMode,
  onBrowseTypeChange,
  onQueryChange,
  onClose,
}: Shelf3DToolbarProps) {
  const ModeIcon = displayMode === "stage" ? GalleryHorizontalEnd : Layers;

  return (
    <header className="shelf-hud-interactive relative z-30 grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 md:h-14 md:grid-cols-[1fr_auto_1fr] md:px-2">
      <h2 className="whitespace-nowrap pl-3 text-display font-black text-ink">唱片架</h2>

      <div
        role="group"
        aria-label="分类"
        className="order-3 col-span-2 flex justify-between gap-x-5 px-3 md:order-none md:col-span-1 md:px-0"
      >
        {BROWSE_OPTIONS.map(({ type, label, name }) => (
          <button
            key={type}
            type="button"
            aria-label={name}
            aria-pressed={browseType === type}
            onClick={() => onBrowseTypeChange(type)}
            className={`whitespace-nowrap border-b-4 py-1 text-subhead font-bold text-ink transition-colors ${
              browseType === type ? "border-ink" : "border-transparent hover:border-ink/40"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex min-w-0 items-center justify-end gap-1">
        <label className="flex h-9 min-w-0 max-w-[220px] flex-1 items-center gap-2 border-b-2 border-ink px-1">
          <Search className="h-3.5 w-3.5 shrink-0 text-ink" />
          <input
            type="text"
            aria-label="在唱片架中搜索"
            placeholder="搜索"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            className="w-full min-w-0 bg-transparent text-subhead text-ink placeholder:text-ink/80 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="清空搜索"
              onClick={() => onQueryChange("")}
              className="shrink-0 text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </label>
        <Button
          variant="ghost"
          className="h-9 !text-ink"
          aria-label={displayMode === "stage" ? "切换为侧栏展示" : "切换为舞台展示"}
          title="切换展示方式（M）"
          onClick={onToggleMode}
        >
          <ModeIcon className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          className="h-9 shrink-0 whitespace-nowrap text-subhead !font-bold !text-ink"
          icon={<X className="h-4 w-4" />}
          onClick={onClose}
        >
          退出
        </Button>
      </div>
    </header>
  );
}
