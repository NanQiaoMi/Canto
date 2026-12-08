"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Disc3 } from "lucide-react";
import { surfaceClassName } from "@/components/ui/base/Surface";
import { usePanelStore } from "@/store/panelStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { usePlaylistGroupStore } from "@/store/playlistGroupStore";
import { useUserAccountStore } from "@/store/userAccountStore";
import { AppleDateTime } from "@/components/widgets/AppleDateTime";
import { MusicCardStack } from "@/components/player/MusicCardStack";
import { HeaderToolbar } from "./HeaderToolbar";

const APPLE_SPRING_CONFIG = {
  type: "spring" as const,
  stiffness: 400,
  damping: 35,
  mass: 1,
  bounce: 0,
};

export function HomeView() {
  const currentView = useUiShellStore((state) => state.currentView);
  const openPanel = usePanelStore((state) => state.openPanel);
  const playlistGroupCount = usePlaylistGroupStore((state) => state.groups?.length || 0);
  const userPlaylistCount = useUserAccountStore((state) => state.userPlaylists?.length || 0);

  const totalPlaylistsCount = playlistGroupCount + userPlaylistCount + 2;

  // ⌘L / Ctrl+L 唤出 3D 歌单架已交由中枢绑定表统一处理（keyboardShortcutsStore 的 toggle-queue），
  // 这里原先也监听同一按键去切换同一面板，两个处理器互相抵消，已移除。

  return (
    <>
      {/* 顶部时钟 */}
      <AnimatePresence>
        {currentView === "home" && (
          <motion.div
            initial={{ opacity: 0, y: -16, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: -16, x: "-50%" }}
            transition={APPLE_SPRING_CONFIG}
            style={{
              zIndex: 10,
              top: "clamp(64px, 9vh, 104px)",
              left: "50%",
              position: "absolute",
            }}
            className="flex items-center justify-center scale-100 pointer-events-none"
          >
            <AppleDateTime />
          </motion.div>
        )}
      </AnimatePresence>

      {/* 主视图层 */}
      <motion.div
        className="absolute inset-0"
        initial={false}
        animate={{
          opacity: currentView === "home" ? 1 : 0,
          x: currentView === "home" ? 0 : -60,
          scale: currentView === "home" ? 1 : 0.94,
        }}
        transition={APPLE_SPRING_CONFIG}
        style={{
          pointerEvents: currentView === "home" ? "auto" : "none",
          visibility: currentView === "home" ? "visible" : "hidden",
          willChange: "transform, opacity",
          transform: "translateZ(0)",
          backfaceVisibility: "hidden",
          zIndex: 20,
        }}
      >
        <HeaderToolbar />

        {/* 1:1 实体黑胶 3D Cover Flow 唱片流动区 */}
        <div
          className="absolute inset-0 pt-40 pb-16"
          style={{
            opacity: currentView === "home" ? 1 : 0,
            transform:
              currentView === "home" ? "translateY(0) scale(1)" : "translateY(30px) scale(0.97)",
            transition: "opacity 0.35s ease, transform 0.35s ease",
            transitionDelay: currentView === "home" ? "0.06s" : "0s",
            willChange: "transform, opacity",
          }}
        >
          <MusicCardStack />
        </div>

        {/* 底部 3D 歌单架悬浮入口 */}
        {currentView === "home" && (
          <motion.div
            initial={{ opacity: 0, y: 16, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            transition={{ delay: 0.25, duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
            className="absolute bottom-5 left-1/2 -translate-x-1/2 z-30 pointer-events-auto"
          >
            <motion.button
              type="button"
              whileHover={{ y: -1.5, scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => openPanel("shelf3D")}
              title="3D 歌单架 (⌘L)"
              aria-label={`打开 3D 歌单架，共 ${totalPlaylistsCount} 张歌单`}
              className={`${surfaceClassName("float")} group relative overflow-hidden h-9 px-4 rounded-full bg-surface-float backdrop-blur-float border-line-strong shadow-float hover:border-white/25 flex items-center gap-2 text-caption font-medium text-fg-secondary hover:text-fg transition-all`}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-b from-white/10 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200"
              />
              <Disc3 className="relative z-10 w-3.5 h-3.5 text-info group-hover:text-fg transition-colors shrink-0" />
              <span className="relative z-10">3D 歌单架</span>
              <kbd className="relative z-10 px-1.5 py-0.5 rounded bg-white/10 border border-line text-caption font-mono leading-none text-fg-tertiary group-hover:text-fg-secondary transition-colors">
                ⌘L
              </kbd>
              <span
                aria-hidden="true"
                className="relative z-10 w-1 h-1 rounded-full bg-white/25 shrink-0"
              />
              <span className="relative z-10 text-fg-tertiary group-hover:text-fg-secondary tabular-nums transition-colors">
                {totalPlaylistsCount}
              </span>
            </motion.button>
          </motion.div>
        )}
      </motion.div>
    </>
  );
}
