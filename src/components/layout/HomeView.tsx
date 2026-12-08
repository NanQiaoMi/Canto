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

        {/* 底部歌单架悬浮入口 */}
        {currentView === "home" && (
          <motion.div
            initial={{ opacity: 0, y: 16, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            transition={{ delay: 0.25, duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
            className="absolute bottom-5 left-1/2 -translate-x-1/2 z-30 pointer-events-auto"
          >
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => openPanel("shelf3D")}
              title="歌单架 (⌘L)"
              aria-label={`打开歌单架，共 ${totalPlaylistsCount} 张歌单`}
              className={`${surfaceClassName("float")} h-9 px-4 rounded-full hover:border-white/20 flex items-center gap-2 text-caption font-medium text-fg-secondary hover:text-fg transition-colors`}
            >
              <Disc3 className="w-3.5 h-3.5 text-fg-secondary shrink-0" />
              <span>歌单架</span>
              <span className="text-fg-tertiary tabular-nums">{totalPlaylistsCount}</span>
            </motion.button>
          </motion.div>
        )}
      </motion.div>
    </>
  );
}
