"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useUiShellStore } from "@/store/uiShellStore";
import { AppleDateTime } from "@/components/widgets/AppleDateTime";
import { MusicCardStack } from "@/components/player/MusicCardStack";
import { useHomeStageLayout } from "@/hooks/useHomeStageLayout";

const APPLE_SPRING_CONFIG = {
  type: "spring" as const,
  stiffness: 400,
  damping: 35,
  mass: 1,
  bounce: 0,
};

export function HomeView() {
  const currentView = useUiShellStore((state) => state.currentView);

  const stage = useHomeStageLayout();

  return (
    <div className="paper contents">
      {/* 顶部时钟 */}
      <AnimatePresence>
        {currentView === "home" && stage.showClock && (
          <motion.div
            initial={{ opacity: 0, y: -16, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: -16, x: "-50%" }}
            transition={APPLE_SPRING_CONFIG}
            style={{
              zIndex: 10,
              top: stage.clockTop,
              left: "50%",
              position: "absolute",
            }}
            className="flex items-center justify-center scale-100 pointer-events-none"
          >
            <AppleDateTime fontSize={stage.clockFontSize} />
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
        {/* 1:1 实体黑胶 3D Cover Flow 唱片流动区 */}
        <div
          className="absolute inset-0"
          style={{
            paddingTop: stage.stageTop,
            paddingBottom: stage.stageBottom,
            opacity: currentView === "home" ? 1 : 0,
            transform:
              currentView === "home" ? "translateY(0) scale(1)" : "translateY(30px) scale(0.97)",
            transition: "opacity 0.35s ease, transform 0.35s ease",
            transitionDelay: currentView === "home" ? "0.06s" : "0s",
            willChange: "transform, opacity",
          }}
        >
          <MusicCardStack sleeveSize={stage.sleeveSize} />
        </div>
      </motion.div>
    </div>
  );
}
