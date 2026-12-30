"use client";

import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { hasOpenPanel } from "@/lib/panels/panelExclusivity";
import { reportStart } from "@/lib/stats/reportStart";
import { usePanelStore } from "@/store/panelStore";
import { DEFAULT_ACHIEVEMENTS } from "@/store/statsAchievements/defaults";
import { useToastStore } from "@/store/toastStore";
import { AwardDisc } from "./AwardDisc";
import styles from "./AwardNote.module.css";

/** 看得见多少秒之后收起 */
const SECONDS = 6;
/** 一次最多画几枚，再多只写数 */
const MAX_DISCS = 4;

/** 真的看得见才算：面板盖着、全屏歌词开着、切到别的网页时都不算 */
function isSeen(note: HTMLElement): boolean {
  if (document.hidden) return false;
  if (!document.elementFromPoint) return true;
  const { left, top, width, height } = note.getBoundingClientRect();
  const front = document.elementFromPoint(left + width / 2, top + height / 2);
  return front !== null && note.contains(front);
}

/**
 * 拿到成就时，顶栏中间的空处放一张小纸条：那里没有歌，也没有按钮。
 * 开着面板时先不放，免得被盖住一半，关了面板再出来。
 * 几个一起来就写在同一张上；没看见就一直等着。点开去看成就。
 */
export function AwardNote() {
  const toasts = useToastStore((state) => state.toasts);
  const dismissToast = useToastStore((state) => state.dismissToast);
  const openPanel = usePanelStore((state) => state.openPanel);
  const isCovered = usePanelStore((state) => hasOpenPanel(state.panels));
  const noteRef = useRef<HTMLDivElement>(null);

  const mine = toasts.filter(
    ({ variant, achievement }) => variant === "achievement" && achievement
  );
  const won = [...new Map(mine.map(({ achievement }) => [achievement!.id, achievement!])).values()];
  const ids = mine.map(({ id }) => id).join();

  // 又来一个就重新数，新的那个也看得到
  useEffect(() => {
    if (!ids) return;
    let seen = 0;
    const timer = window.setInterval(() => {
      const note = noteRef.current;
      if (!note || !isSeen(note) || note.matches(":hover, :focus-within")) return;
      seen += 1;
      if (seen >= SECONDS) ids.split(",").forEach(dismissToast);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [ids, dismissToast]);

  const close = () => mine.forEach(({ id }) => dismissToast(id));
  const isSingle = won.length === 1;

  return (
    <div role="status" className={styles.place}>
      {won.length > 0 && !isCovered && (
        <div ref={noteRef} className={styles.note}>
          <button
            type="button"
            title="看成就"
            onClick={() => {
              close();
              reportStart.set("awards");
              openPanel("dnaJournal");
            }}
            className={styles.open}
          >
            <span className={styles.discs}>
              {won.slice(-MAX_DISCS).map(({ id }) => {
                const award = DEFAULT_ACHIEVEMENTS.find((item) => item.id === id);
                return (
                  award && (
                    <AwardDisc
                      key={id}
                      award={{ ...award, unlocked: true }}
                      className={styles.disc}
                    />
                  )
                );
              })}
            </span>
            <span className={styles.text}>
              <b>{isSingle ? won[0].name : `${won.length} 个新成就`}</b>
              <span>{isSingle ? won[0].description : won.map(({ name }) => name).join("、")}</span>
            </span>
          </button>
          <button type="button" onClick={close} aria-label="关闭提示" className={styles.close}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
