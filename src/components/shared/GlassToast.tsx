"use client";

import React, { useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { usePathname } from "next/navigation";
import { Word } from "@/components/paper/SideSheet";
import { useUiShellStore } from "@/store/uiShellStore";
import { usePanelStore } from "@/store/panelStore";
import { useToastStore, type ToastMessage } from "@/store/toastStore";
import { parseToastMessage, type ToastKind } from "@/lib/toast/toastFormat";
import { X } from "lucide-react";

const EDGE: Record<ToastMessage["type"], string> = {
  success: "border-spot",
  info: "border-ink",
  warning: "border-field",
  error: "border-danger",
};

/** 一张小纸条：左边一道色线分轻重，文字直接说事 */
const ToastItem: React.FC<{ toast: ToastMessage }> = ({ toast }) => {
  const dismissToast = useToastStore((state) => state.dismissToast);
  const { title, subtitle } = useMemo(
    () => parseToastMessage(toast.message, toast.kind),
    [toast.message, toast.kind]
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      role={toast.type === "error" ? "alert" : "status"}
      className={`paper pointer-events-auto flex w-max max-w-[min(28rem,calc(100vw-32px))] items-center gap-3 border-l-4 bg-sheet py-3 pl-4 pr-3 text-body text-ink shadow-float ${EDGE[toast.type] ?? EDGE.info}`}
    >
      <p className="min-w-0 flex-1 break-words font-semibold">
        {title}
        {subtitle && <span className="ml-3 font-normal text-soft">{subtitle}</span>}
      </p>
      {toast.action && (
        <Word
          title={`${toast.action.label}（Ctrl+Z）`}
          onClick={() => {
            toast.action?.run();
            dismissToast(toast.id);
          }}
        >
          {toast.action.label}
        </Word>
      )}
      <button
        type="button"
        onClick={() => dismissToast(toast.id)}
        className="shrink-0 p-1 text-soft hover:text-ink"
        aria-label="关闭提示"
        title="关闭提示"
      >
        <X className="h-4 w-4" />
      </button>
    </motion.div>
  );
};

export const GlassToastContainer: React.FC = () => {
  const toasts = useToastStore((state) => state.toasts);
  // S6-8b：成就 toast 由 AchievementToast 按 variant 渲染；同一队列只由一个宿主展示。
  // 首页、播放页和唱片钟换歌时整个画面都会换成新歌，不必再弹「正在播放」。
  const isMainPage = usePathname() === "/";
  const isVisualizer = useUiShellStore((state) => state.currentView === "visualization");
  const isClock = usePanelStore((state) => state.panels.recordClock);
  const isSongOnScreen = isClock || (isMainPage && !isVisualizer);
  const regularToasts = toasts.filter(
    (toast) =>
      toast.variant !== "achievement" &&
      !(isSongOnScreen && parseToastMessage(toast.message, toast.kind).isPlayback)
  );

  // 面板开着时焦点出不来，够不到提示里的「撤销」，所以 Ctrl+Z 也认
  const undoable = regularToasts.findLast((toast) => toast.action);
  const dismissToast = useToastStore((state) => state.dismissToast);
  useEffect(() => {
    if (!undoable) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      const isUndo = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z";
      if (!isUndo || event.shiftKey || event.altKey) return;
      if (event.target instanceof Element && event.target.matches("input, textarea")) return;
      event.preventDefault();
      event.stopPropagation();
      undoable.action?.run();
      dismissToast(undoable.id);
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [undoable, dismissToast]);

  return (
    <div
      data-fly="notice"
      className="fixed top-[72px] sm:top-[88px] left-1/2 -translate-x-1/2 z-[999999] space-y-2 pointer-events-none flex flex-col items-center"
    >
      <AnimatePresence mode="popLayout">
        {regularToasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} />
        ))}
      </AnimatePresence>
    </div>
  );
};

// 单独调用的 Toast 函数（S6-12a：实现下沉到 store 动作层，避免 store -> components 反向依赖）
export { toast } from "@/store/actions/uiActions";

// Hook 版本的 Toast
export const useGlassToast = () => {
  const showToast = useToastStore((state) => state.showToast);
  return {
    showToast: (
      message: string,
      type: "success" | "error" | "warning" | "info" = "info",
      duration?: number,
      options?: { kind?: ToastKind }
    ) => {
      showToast(message, type, duration, options);
    },
  };
};
