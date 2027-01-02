"use client";

import React, { useMemo } from "react";
import { SOUND_LOOKS, type SoundLook } from "@/lib/audio/soundLooks";
import { usePlayerStore } from "@/store/playerStore";
import { useSoundLookStore } from "@/store/soundLookStore";
import { BarSlider, SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import { MARK_HEIGHT, MARK_WIDTH, drawLook } from "./lookMarks";
import styles from "./SoundLooksPanel.module.css";

const WORDS: Record<SoundLook, { name: string; note: string }> = {
  room: { name: "房间", note: "在小屋子里放，声音挨着你" },
  live: { name: "现场", note: "声音散出去，过一会儿才落下来" },
  nextDoor: { name: "隔壁房间", note: "隔着一堵墙，只剩低音" },
  radio: { name: "老收音机", note: "小喇叭，低音和高音都出不来" },
  wide: { name: "更宽", note: "伴奏往两边拉开，人声留在中间" },
  tape: { name: "老磁带", note: "音高微微地飘，高音磨掉一点" },
};

function LookTile({ look }: { look: SoundLook }) {
  const isOn = useSoundLookStore((state) => state.look === look);
  const depth = useSoundLookStore((state) => state.depths[look]);
  const toggle = useSoundLookStore((state) => state.toggle);
  const lines = useMemo(() => drawLook(look, depth / 100), [look, depth]);
  const { name, note } = WORDS[look];
  return (
    <button
      type="button"
      data-setting
      aria-pressed={isOn}
      className={styles.tile}
      onClick={() => toggle(look)}
    >
      <svg viewBox={`0 0 ${MARK_WIDTH} ${MARK_HEIGHT}`} aria-hidden="true">
        {lines.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </svg>
      <b>{name}</b>
      <span>{note}</span>
    </button>
  );
}

interface SoundLooksPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SoundLooksPanel({ isOpen, onClose }: SoundLooksPanelProps) {
  const look = useSoundLookStore((state) => state.look);
  const last = useSoundLookStore((state) => state.last);
  const depth = useSoundLookStore((state) => (state.last ? state.depths[state.last] : 50));
  const compare = useSoundLookStore((state) => state.compare);
  const setDepth = useSoundLookStore((state) => state.setDepth);
  const isPlaying = usePlayerStore((state) => state.isPlaying);

  const hint = !isPlaying
    ? "现在没在放歌，放起来就能听到。"
    : !last
      ? "点一种就能听到，再点一下关掉。"
      : look === "wide"
        ? "左右两边本来就一样的老录音，听不出变化。"
        : look
          ? "再点一下就关掉。"
          : `正在听原声，再点「听原声」回到${WORDS[last].name}。`;

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="音效"
      width={700}
      actions={
        <Word aria-pressed={Boolean(last) && !look} disabled={!last} onClick={compare}>
          听原声
        </Word>
      }
      footer={
        <>
          <span className="text-soft">重新打开播放器，总是从原声开始</span>
          <b>{look ? WORDS[look].name : "原声"}</b>
        </>
      }
    >
      <div className={`${sheetStyles.body} mt-[22px]`}>
        <div role="group" aria-label="音效" className={styles.grid}>
          {SOUND_LOOKS.map((item) => (
            <LookTile key={item} look={item} />
          ))}
        </div>
        <div className="mt-5 shrink-0">
          {last && (
            <BarSlider
              label={`${WORDS[last].name}的深浅`}
              value={depth}
              display={`${depth}%`}
              onChange={setDepth}
            />
          )}
          <p className="py-2 text-soft" role="status">
            {hint}
          </p>
        </div>
      </div>
    </SideSheet>
  );
}
