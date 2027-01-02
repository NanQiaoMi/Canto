import React, { useMemo } from "react";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { hasCover } from "@/hooks/useMissingCovers";
import type { Song } from "@/types/song";
import styles from "./CoverStack.module.css";

const COUNT = 3;

/** 一叠封面：取这些歌里前三张不重样的，最前面的压在最上；都没有封面就放一张刻线唱片 */
export function CoverStack({ songs }: { songs: Song[] }) {
  const covers = useMemo(() => {
    const found = new Set<string>();
    for (const { cover } of songs) {
      if (hasCover(cover)) found.add(cover);
      if (found.size === COUNT) break;
    }
    return found.size > 0 ? [...found] : [undefined];
  }, [songs]);

  return (
    <span className={styles.stack} aria-hidden="true">
      {covers.map((cover, index) => (
        <span
          key={cover ?? "blank"}
          className={styles.cover}
          style={{ left: index * 14, top: index * 5, zIndex: COUNT - index }}
        >
          <CoverImage src={cover} alt="" size="sm" sizes="46px" className="object-cover" />
        </span>
      ))}
    </span>
  );
}
