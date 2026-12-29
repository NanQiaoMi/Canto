"use client";

import React, { useEffect, useLayoutEffect } from "react";
import { AchievementToastContainer } from "@/components/shared/AchievementToast";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useMediaSession } from "@/hooks/useMediaSession";
import { useCoverInk } from "@/hooks/useCoverInk";
import { useDynamicTheme } from "@/hooks/useDynamicTheme";
import { useElectron } from "@/hooks/useElectron";
import { useTabSong } from "@/hooks/useTabSong";
import { usePauseWhenAway } from "@/hooks/usePauseWhenAway";
import { useStorageDoor } from "@/hooks/useStorageDoor";
import { useStorageDegradedToast } from "@/hooks/useStorageDegradedToast";
import { bootstrapApp } from "@/lib/bootstrap";
import { hydrateStores } from "@/lib/bootstrapStores";
import { runDueBackup } from "@/store/actions/backupActions";
import { watchLibrary } from "@/store/actions/libraryHealthActions";
import { compactExistingStorage } from "@/lib/storage/safeStorage";

import { GestureController } from "@/components/interaction/GestureController";
import { GestureFeedback } from "@/components/interaction/GestureFeedback";
import { TopEdgeSearchTrigger } from "@/components/layout/TopEdgeSearchTrigger";
import { CantoSplashScreen } from "@/components/layout/splash/CantoSplashScreen";
import { PanelErrorBoundary } from "@/components/shared/PanelErrorBoundary";
import { SongMenu } from "@/components/paper/SongMenu";
import { SourceManagementModal } from "@/components/sources/SourceManagementModal";
import { GlassToastContainer } from "@/components/shared/GlassToast";

export function GlobalClientComponents() {
  // 必须先于所有 useEffect 恢复持久化数据：useAudioPlayer 的 effect 会写 playerStore，
  // 若抢在恢复之前，默认值（无当前歌曲、默认音量）会覆盖用户上次的播放状态。
  useLayoutEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopWatching: (() => void) | undefined;
    let isGone = false;
    void hydrateStores().then(
      () => {
        if (isGone) return;
        stopWatching = watchLibrary();
        // 到期的自动备份：等开屏和首页忙完再做
        timer = setTimeout(() => void runDueBackup(), 15_000);
      },
      (error: unknown) => {
        console.error("[Bootstrap] Persisted store hydration failed; keeping default UI.", error);
      }
    );
    return () => {
      isGone = true;
      clearTimeout(timer);
      stopWatching?.();
    };
  }, []);
  useAudioPlayer();
  useMediaSession();
  useTabSong();
  useElectron();
  useStorageDoor();
  usePauseWhenAway();
  useStorageDegradedToast();
  // 白天 / 夜间对曲库同样生效，所以主题在根布局应用
  useDynamicTheme();
  useCoverInk();

  // 应用初始化时自动自愈清理历史膨胀存储
  useEffect(() => {
    compactExistingStorage();
    void bootstrapApp();
  }, []);

  return (
    <>
      {/* 开屏：SSR 首帧即覆盖全屏，播完后自行卸载；是否播放由 <head> 引导脚本决定 */}
      <CantoSplashScreen />
      <TopEdgeSearchTrigger />
      <AchievementToastContainer />
      {/* 全局唯一 toast 宿主（layout 级，覆盖 / 与 /data-manager 等全部路由）。
          toast 是非必要 UI：崩溃时静默降级，绝不拖垮主界面与播放。 */}
      <div data-global-host="toast">
        <PanelErrorBoundary panelName="Toast Overlay" silent>
          <GlassToastContainer />
        </PanelErrorBoundary>
      </div>
      <PanelErrorBoundary panelName="Song Menu" silent>
        <SongMenu />
      </PanelErrorBoundary>
      <GestureController />
      <GestureFeedback />
      {/* 全局唯一音源管理宿主：开合由 sourceConfigStore.isManagementModalOpen 守护。 */}
      <div data-global-host="source-modal">
        <SourceManagementModal />
      </div>
    </>
  );
}
