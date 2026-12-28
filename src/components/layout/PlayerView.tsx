"use client";

import React from "react";
import { FullscreenLyrics } from "@/components/lyrics/FullscreenLyrics";
import { PlayerStage } from "@/components/player/PlayerStage";
import { useShownView } from "@/hooks/useShownView";
import { useUiShellStore } from "@/store/uiShellStore";

/** 播放页，以及从它进入的全屏歌词 */
export function PlayerView() {
  const { view, lyrics } = useShownView();
  const setFullscreenLyrics = useUiShellStore((state) => state.setFullscreenLyrics);
  if (view !== "player") return null;
  return (
    <>
      <div className="paper absolute inset-0 z-20 bg-paper">
        <PlayerStage />
      </div>
      {lyrics && <FullscreenLyrics onClose={() => setFullscreenLyrics(false)} />}
    </>
  );
}
