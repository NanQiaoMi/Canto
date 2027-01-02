"use client";

import React, { useEffect, useRef, useState } from "react";
import { EngravedDisc } from "@/components/paper/EngravedDisc";
import { usePlaybackProgress } from "@/components/paper/PaperProgress";
import { spinAlone } from "@/lib/disc/turntable";
import type { Song } from "@/types/song";
import { LABEL_RADIUS, recordProgress } from "./recordFacts";
import { Rings } from "./Rings";
import { ShelfTracks, type ShelfTracksProps } from "./ShelfTracks";
import { discSongOf, type ShelfRecordItem } from "./shelfSections";
import { Sleeve } from "./Sleeve";
import { titleUnits, type StageLayout } from "./stageLayout";
import { useSpineInk } from "./useSpineInk";
import styles from "./ShelfStage.module.css";

type PlaybackProps = Omit<ShelfTracksProps, "item" | "columns" | "pointedSongId" | "onPoint">;

interface ShelfStageProps extends PlaybackProps {
  item: ShelfRecordItem | null;
  layout: StageLayout;
  isSpinning: boolean;
  /** 正在从头到尾放这一张 */
  isLoaded: boolean;
}

/** 整张放到哪里。时间一直在变，单独订阅，不牵动整个展台 */
function Progress({ songs, currentSongId }: { songs: Song[]; currentSongId: string }) {
  const { currentTime } = usePlaybackProgress();
  const share = recordProgress(songs, currentSongId, currentTime);
  const index = songs.findIndex(({ id }) => id === currentSongId);
  return (
    <div
      className={styles.whole}
      role="img"
      aria-label={`整张放到第 ${index + 1} 首，共 ${songs.length} 首`}
      style={{ "--share": share.toFixed(4) } as React.CSSProperties}
    />
  );
}

/** 播放时慢慢转起来，暂停时慢慢停住；停在哪儿就从哪儿接着转 */
function SpinningPrint({ item, isSpinning }: { item: ShelfRecordItem; isSpinning: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const spin = useRef<ReturnType<typeof spinAlone>>(null);
  useEffect(() => {
    spin.current = ref.current && spinAlone(ref.current);
    return () => spin.current?.remove();
  }, []);
  useEffect(() => spin.current?.turn(isSpinning), [isSpinning]);
  return (
    <div ref={ref} data-spin className={styles.spin}>
      <EngravedDisc className={styles.print} song={discSongOf(item)} />
    </div>
  );
}

/** 展台上的一张：铺满它的颜色，封面的线刻印在颜色上，封面立在前面 */
function StageSet({
  item,
  layout,
  isSpinning,
  isLoaded,
  ...playback
}: ShelfStageProps & { item: ShelfRecordItem }) {
  const ink = useSpineInk(item);
  const [pointedSongId, setPointedSongId] = useState<string | null>(null);
  const { songs, currentSongId, onPlaySong } = playback;
  const pointing = { pointedSongId, onPoint: setPointedSongId };
  return (
    <section
      data-sleeve
      data-set
      className={styles.set}
      aria-label={item.title}
      style={{ ...ink, "--units": titleUnits(item.title).toFixed(2) } as React.CSSProperties}
    >
      <div data-curtain className={styles.curtain}>
        <div className={styles.crop}>
          <div data-disc className={styles.disc}>
            <SpinningPrint item={item} isSpinning={isSpinning} />
            <svg viewBox="0 0 100 100" className={styles.label} aria-hidden="true">
              <circle cx="50" cy="50" r={LABEL_RADIUS} />
            </svg>
            {!item.song && (
              <Rings
                songs={songs}
                currentSongId={currentSongId}
                onPlaySong={onPlaySong}
                {...pointing}
              />
            )}
          </div>
        </div>
        <div className={styles.info}>
          <ShelfTracks item={item} columns={layout.columns} {...pointing} {...playback} />
        </div>
        {isLoaded && currentSongId && <Progress songs={songs} currentSongId={currentSongId} />}
      </div>
      <Sleeve item={item} songs={songs} />
    </section>
  );
}

/** 展台：抽出来的那张放在这里。没抽时高度是零，整面都是架子 */
export function ShelfStage({ item, ...rest }: ShelfStageProps) {
  const { stage, cover, disc } = rest.layout;
  return (
    <div
      data-stage
      data-empty={!item || undefined}
      className={styles.stage}
      style={
        {
          "--s": `${stage}px`,
          "--cover": `${cover}px`,
          "--disc-size": `${disc}px`,
        } as React.CSSProperties
      }
    >
      {/* 正在收走的那张的影子，由 stageFlight.ts 放进来、放完拿走 */}
      <div data-ghosts className={styles.ghosts} aria-hidden="true" inert />
      {item && <StageSet key={item.id} item={item} {...rest} />}
    </div>
  );
}
