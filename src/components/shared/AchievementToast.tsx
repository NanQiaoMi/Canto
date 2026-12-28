"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { useToastStore, type ToastMessage } from "@/store/toastStore";

/**
 * S6-8b：成就 toast 的数据/生命周期在 toastStore（variant="achievement"）。
 * 本组件只负责成就专属视觉；自动消失由 toastStore 的 duration 定时器统一处理，
 * 这里不再自建 4000ms 定时器，也不再持有第二份队列。
 */
const AchievementToastItem: React.FC<{ toast: ToastMessage }> = ({ toast }) => {
  const dismissToast = useToastStore((state) => state.dismissToast);
  const achievement = toast.achievement;

  if (!achievement) return null;

  return (
    <motion.div
      initial={{ opacity: 0, x: 40 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      role="status"
      className="paper flex max-w-[calc(100vw-40px)] items-center gap-4 border-l-4 border-spot bg-sheet py-4 pl-5 pr-3 text-ink shadow-float"
    >
      <div className="shrink-0 text-3xl">{achievement.icon}</div>
      <div className="min-w-0 flex-1">
        <div className="text-title font-bold">{achievement.name}</div>
        <div className="mt-0.5 text-body text-soft">{achievement.description}</div>
      </div>
      <button
        type="button"
        onClick={() => dismissToast(toast.id)}
        aria-label="关闭提示"
        title="关闭提示"
        className="shrink-0 p-1 text-soft hover:text-ink"
      >
        <X className="h-4 w-4" />
      </button>
    </motion.div>
  );
};

export const AchievementToastContainer: React.FC = () => {
  const toasts = useToastStore((state) => state.toasts);
  const achievements = toasts.filter((toast) => toast.variant === "achievement");

  return (
    <div
      data-fly="award"
      className="fixed right-5 top-[72px] sm:right-[6vw] sm:top-[88px] z-[9999] space-y-3 pointer-events-none"
    >
      <AnimatePresence mode="popLayout">
        {achievements.map((toast) => (
          <div key={toast.id} className="pointer-events-auto">
            <AchievementToastItem toast={toast} />
          </div>
        ))}
      </AnimatePresence>
    </div>
  );
};
