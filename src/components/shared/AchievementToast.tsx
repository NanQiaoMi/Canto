"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { AwardDisc } from "@/components/paper/AwardDisc";
import { DEFAULT_ACHIEVEMENTS } from "@/store/statsAchievements/defaults";
import { useToastStore, type ToastMessage } from "@/store/toastStore";

/** 一次最多画几枚，再多只写数 */
const MAX_DISCS = 4;

/**
 * S6-8b：成就 toast 的数据/生命周期在 toastStore（variant="achievement"），到时自动消失也归它管。
 * 一次拿到几个就合成一张纸条，不摞成一叠。
 */
function AwardSlip({ toasts }: { toasts: ToastMessage[] }) {
  const dismissToast = useToastStore((state) => state.dismissToast);
  const won = toasts.flatMap((toast) => toast.achievement ?? []);
  const isSingle = won.length === 1;

  return (
    <motion.div
      initial={{ opacity: 0, x: -40 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      role="status"
      className="paper pointer-events-auto flex w-max max-w-[min(24rem,calc(100vw-40px))] items-start gap-3 border-l-4 border-spot bg-sheet py-3 pl-4 pr-3 text-ink sm:py-4 sm:pl-5 shadow-float"
    >
      <div
        className={`flex min-w-0 items-center gap-x-4 gap-y-3 ${isSingle ? "" : "sm:flex-col sm:items-start"}`}
      >
        <div className="flex shrink-0 -space-x-3 sm:space-x-2">
          {won.slice(0, MAX_DISCS).map(({ id }) => {
            const award = DEFAULT_ACHIEVEMENTS.find((item) => item.id === id);
            return (
              award && (
                <AwardDisc
                  key={id}
                  award={{ ...award, unlocked: true }}
                  className="h-11 w-11 max-sm:[&:nth-child(4)]:hidden sm:h-16 sm:w-16"
                />
              )
            );
          })}
        </div>
        <div className="min-w-0">
          <div className="text-title font-bold">
            {isSingle ? won[0].name : `拿到 ${won.length} 个成就`}
          </div>
          <div className={`mt-0.5 text-body text-soft ${isSingle ? "" : "hidden sm:block"}`}>
            {isSingle ? won[0].description : won.map(({ name }) => name).join("、")}
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={() => toasts.forEach((toast) => dismissToast(toast.id))}
        aria-label="关闭提示"
        title="关闭提示"
        className="relative shrink-0 p-1 text-soft hover:text-ink"
      >
        <X className="h-4 w-4" />
      </button>
    </motion.div>
  );
}

/** 左下角、播放条上方（手机首页没有播放条，就贴着底部导航，不挡播放键）：右边是面板，右上角是面板的按钮 */
export const AchievementToastContainer: React.FC = () => {
  const toasts = useToastStore((state) => state.toasts);
  const won = toasts.filter((toast) => toast.variant === "achievement" && toast.achievement);

  return (
    <div
      data-fly="award"
      className="pointer-events-none fixed bottom-[68px] left-5 z-[9999] sm:left-[6vw] [body:has([data-fly=playbar])_&]:bottom-[142px] min-[760px]:!bottom-[104px] [body:has([data-stage-on]):not(:has([aria-modal=true]))_&]:!bottom-auto [body:has([data-stage-on]):not(:has([aria-modal=true]))_&]:top-[136px]"
    >
      <AnimatePresence>{won.length > 0 && <AwardSlip toasts={won} />}</AnimatePresence>
    </div>
  );
};
