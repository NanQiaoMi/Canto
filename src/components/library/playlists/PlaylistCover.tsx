import React from "react";
import { EmptyArt } from "@/components/paper/EmptyArt";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { hasCover } from "@/hooks/useMissingCovers";
import type { Playlist } from "@/types/song";
import { isPlaceholderCover } from "@/utils/placeholderCover";
import styles from "./PlaylistCover.module.css";

const GRID = 4;

/** 歌单用哪几张图：自己的封面优先，没有就从歌里借，凑够四张拼一张，不够只用第一张 */
export function playlistCovers(playlist: Pick<Playlist, "cover" | "songs">): string[] {
  if (hasCover(playlist.cover)) return [playlist.cover];
  const found = new Set<string>();
  for (const { cover } of playlist.songs) {
    if (!hasCover(cover) || isPlaceholderCover(cover)) continue;
    found.add(cover);
    if (found.size === GRID) return [...found];
  }
  return [...found].slice(0, 1);
}

/** 每一项末尾的长度减半，前面的媒体条件不动 */
const halfSizes = (sizes: string) =>
  sizes
    .split(",")
    .map((item) =>
      item.replace(/([\d.]+)(px|vw|rem|em)\s*$/, (_, size, unit) => `${Number(size) / 2}${unit}`)
    )
    .join(",");

interface PlaylistCoverProps {
  covers: string[];
  sizes?: string;
  priority?: boolean;
  className?: string;
}

/** 歌单封面：一张铺满、四张拼格，没有图就是一张空唱片。只作装饰，名字由旁边的字说 */
export const PlaylistCover = React.memo(function PlaylistCover({
  covers,
  sizes,
  priority,
  className = "",
}: PlaylistCoverProps) {
  const kind = covers.length === 0 ? "blank" : covers.length >= GRID ? "four" : "single";

  return (
    <div
      aria-hidden="true"
      data-cover={kind}
      className={`relative aspect-square overflow-hidden bg-sheet text-ink ${className}`}
    >
      {kind === "blank" && (
        <div className={styles.blank}>
          <EmptyArt kind="record" className={styles.record} />
        </div>
      )}
      {kind === "single" && (
        <CoverImage
          src={covers[0]}
          alt=""
          sizes={sizes}
          priority={priority}
          className="object-cover"
        />
      )}
      {kind === "four" && (
        <div className="absolute inset-0 grid grid-cols-2 grid-rows-2">
          {covers.slice(0, GRID).map((cover) => (
            <div key={cover} className="relative overflow-hidden">
              <CoverImage
                src={cover}
                alt=""
                sizes={sizes && halfSizes(sizes)}
                priority={priority}
                className="object-cover"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
