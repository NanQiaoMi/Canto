"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { UnifiedDataManagerHub } from "@/components/library/UnifiedDataManagerHub";
import { PanelOrchestrator } from "@/components/layout/PanelOrchestrator";
import { PlayBar } from "@/components/paper/PlayBar";
import { TopBar } from "@/components/paper/TopBar";
import { useListKeys } from "@/hooks/useListKeys";
import { useMissingCovers } from "@/hooks/useMissingCovers";
import { useRouteArrival, useRouteTravel } from "@/hooks/useRouteTravel";
import { useRestoreAfterHydration } from "@/hooks/useRestoreAfterHydration";
import { usePlayerStore } from "@/store/playerStore";
import { useUiShellStore } from "@/store/uiShellStore";

export default function DataManagerPage() {
  const travel = useRouteTravel();
  useRouteArrival("/data-manager");
  useListKeys(true);
  const [isRestored, setIsRestored] = useState(false);
  useRestoreAfterHydration(useCallback(() => setIsRestored(true), []));

  // 刷新后当前歌曲不带封面：补上，播放条和专色才对得上
  const currentSong = usePlayerStore((state) => state.currentSong);
  useMissingCovers(useMemo(() => (currentSong ? [currentSong] : []), [currentSong]));

  // 播放页、可视化都在主页面里：面板里点了“打开可视化”之类的按钮，就带用户过去。
  // 进曲库先把当前视图归到首页，这样之后任何一次切换都看得出来。
  useEffect(() => {
    if (!isRestored) return;
    useUiShellStore.getState().setCurrentView("home");
    return useUiShellStore.subscribe((state, previous) => {
      if (state.currentView !== previous.currentView && state.currentView !== "home") {
        travel("/");
      }
    });
  }, [isRestored, travel]);

  return (
    <div data-scene="library" className="fixed inset-0 overflow-hidden bg-paper">
      <TopBar page="library" />
      <div
        data-fly="library"
        className="absolute inset-x-0 bottom-[130px] top-[60px] min-[760px]:bottom-[84px] min-[760px]:top-[76px]"
      >
        <UnifiedDataManagerHub
          initialTab="songs"
          isStandalonePage={true}
          onClose={() => travel("/")}
        />
      </div>
      <PlayBar />
      <PanelOrchestrator />
    </div>
  );
}
