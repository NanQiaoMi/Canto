import React, { memo, useDeferredValue, useRef } from "react";
import type { Song } from "@/types/song";
import {
  POSTER_TEMPLATE_META,
  withTemplate,
  type PosterConfig,
  type PosterTemplate,
} from "@/utils/posterWorkshop";
import { PosterPreview } from "./PosterTemplates";

const DRAWN_WIDTH = 800;
const WIDTH = 68;

interface PosterStylesProps {
  song: Song;
  lyric: string;
  config: PosterConfig;
  onPick: (template: PosterTemplate) => void;
}

/** 十种样子，每种都用这首歌和选好的几句印一张小的 */
export function PosterStyles({ song, lyric, config, onPick }: PosterStylesProps) {
  // 拖滑杆时先顾大图，小图闲下来再跟上
  const settled = useDeferredValue(config);
  const settledLyric = useDeferredValue(lyric);
  return (
    <div
      role="group"
      aria-label="样子"
      className="grid grid-cols-[repeat(auto-fill,68px)] justify-between gap-x-2 gap-y-4 pt-1"
    >
      {POSTER_TEMPLATE_META.map(({ id, nameZh }) => {
        const isPicked = config.template === id;
        return (
          <button
            key={id}
            type="button"
            aria-label={nameZh}
            aria-pressed={isPicked}
            onClick={() => onPick(id)}
            className="group text-left"
          >
            <span
              className={`block outline-offset-2 ${
                isPicked
                  ? "outline outline-[3px] outline-ink"
                  : "group-hover:outline group-hover:outline-1 group-hover:outline-ink"
              }`}
            >
              <SmallPoster template={id} song={song} lyric={settledLyric} config={settled} />
            </span>
            <span
              className={`mt-2 block truncate text-body ${isPicked ? "font-bold" : "text-soft"}`}
            >
              {nameZh}
            </span>
          </button>
        );
      })}
    </div>
  );
}

const SmallPoster = memo(function SmallPoster({
  template,
  song,
  lyric,
  config,
}: Omit<PosterStylesProps, "onPick"> & { template: PosterTemplate }) {
  const ref = useRef<HTMLDivElement>(null);
  const height = DRAWN_WIDTH / config.aspectRatio;
  const scale = WIDTH / DRAWN_WIDTH;
  return (
    <span
      aria-hidden="true"
      data-small-poster={template}
      className="pointer-events-none block overflow-hidden border border-line [&_*]:!animate-none"
      style={{ width: WIDTH, height: height * scale }}
    >
      <span
        className="block origin-top-left"
        style={{ width: DRAWN_WIDTH, height, transform: `scale(${scale})` }}
      >
        <PosterPreview
          song={song}
          lyric={lyric}
          config={withTemplate(config, template)}
          posterRef={ref}
          renderHeight={height}
        />
      </span>
    </span>
  );
});
