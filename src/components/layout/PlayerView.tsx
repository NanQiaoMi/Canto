"use client";

import React from "react";
import { AnimatePresence } from "framer-motion";
import { FullscreenLyrics } from "@/components/lyrics/FullscreenLyrics";
import { PlayerStage } from "@/components/player/PlayerStage";
import { useUiShellStore } from "@/store/uiShellStore";

/** 播放页，以及从它进入的全屏歌词 */
export function PlayerView() {
  const isPlayer = useUiShellStore((state) => state.currentView === "player");
  const isFullscreenLyrics = useUiShellStore((state) => state.fullscreenSurface === "lyrics");
  const setFullscreenLyrics = useUiShellStore((state) => state.setFullscreenLyrics);
  if (!isPlayer) return null;
  return (
    <>
      <div className="paper absolute inset-0 z-20 bg-paper">
        <PlayerStage />
      </div>
      <AnimatePresence>
        {isFullscreenLyrics && <FullscreenLyrics onClose={() => setFullscreenLyrics(false)} />}
      </AnimatePresence>
    </>
  );
}
