"use client";

import React, { useMemo, useState } from "react";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { playTactileTick } from "@/lib/audio/tactileSound";
import { peekListeningHistory } from "@/lib/stats/listeningHistory";
import type { Song } from "@/types/song";
import { backFacts } from "./recordFacts";
import type { ShelfRecordItem } from "./shelfSections";
import styles from "./ShelfStage.module.css";

/** 封套正面：一张封面，或四张拼一张；没有封面就印名字 */
export function SleeveFront({ covers, title }: Pick<ShelfRecordItem, "covers" | "title">) {
  return (
    <div className={styles.front} data-grid={covers.length > 1 || undefined} aria-hidden="true">
      {covers.length > 0 ? (
        covers.map((cover) => (
          <span key={cover}>
            <CoverImage src={cover} alt="" sizes="400px" className="object-cover" />
          </span>
        ))
      ) : (
        <b>{title}</b>
      )}
    </div>
  );
}

/** 展台上的封套，点一下翻到背面 */
export function Sleeve({ item, songs }: { item: ShelfRecordItem; songs: Song[] }) {
  const [isBack, setIsBack] = useState(false);
  const facts = useMemo(
    () => (isBack ? backFacts(songs, peekListeningHistory()) : []),
    [isBack, songs]
  );
  return (
    <div data-cover className={styles.cover}>
      <div className={styles.flip} data-back={isBack || undefined}>
        <SleeveFront covers={item.covers} title={item.title} />
        <div className={styles.back} role="status">
          {isBack && facts.length === 0 && <p>这张的曲目还没读到，没有可写的。</p>}
          {facts.map(({ big, small }) => (
            <p key={small}>
              <b>{big}</b>
              {small}
            </p>
          ))}
        </div>
      </div>
      <button
        type="button"
        className={styles.turn}
        aria-label={isBack ? "翻回封面" : "翻到背面"}
        title={isBack ? "翻回封面" : "翻到背面"}
        onClick={() => {
          playTactileTick({ type: "snap" });
          setIsBack(!isBack);
        }}
      />
    </div>
  );
}
