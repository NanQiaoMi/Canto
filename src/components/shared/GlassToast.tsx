"use client";

import React, { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { usePathname } from "next/navigation";
import { Word } from "@/components/paper/SideSheet";
import { useUiShellStore } from "@/store/uiShellStore";
import { usePanelStore } from "@/store/panelStore";
import { useToastStore, type ToastMessage } from "@/store/toastStore";
import { parseToastMessage, type ToastKind } from "@/lib/toast/toastFormat";
import { X } from "lucide-react";
import styles from "./Notices.module.css";

/** 纸条上的一条：左边一道色线分轻重，文字直接说事 */
function NoticeRow({ toast }: { toast: ToastMessage }) {
  const dismissToast = useToastStore((state) => state.dismissToast);
  const { title, subtitle } = parseToastMessage(toast.message, toast.kind);

  return (
    <div
      role={toast.type === "error" ? "alert" : "status"}
      className={`${styles.row} ${styles[toast.type] ?? ""}`}
    >
      <p className={styles.text}>
        {title}
        {subtitle && <span>{subtitle}</span>}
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
    </div>
  );
}

/** 同一句话连着来只留最后一条；能撤销的每条都留 */
const withoutRepeats = (toasts: ToastMessage[]) =>
  toasts.filter(
    (toast, index) =>
      toast.action || !toasts.slice(index + 1).some(({ message }) => message === toast.message)
  );

export const GlassToastContainer: React.FC = () => {
  const toasts = useToastStore((state) => state.toasts);
  // S6-8b：成就 toast 由 AchievementToast 按 variant 渲染；同一队列只由一个宿主展示。
  // 换歌只在看不到歌名的地方说一声：可视化页。别处的画面、播放条或唱片钟上已经写着。
  const isMainPage = usePathname() === "/";
  const isVisualizer = useUiShellStore((state) => state.currentView === "visualization");
  const isClock = usePanelStore((state) => state.panels.recordClock);
  const isSongHidden = isMainPage && isVisualizer && !isClock;
  const regularToasts = withoutRepeats(
    toasts.filter(
      (toast) =>
        toast.variant !== "achievement" &&
        (isSongHidden || !parseToastMessage(toast.message, toast.kind).isPlayback)
    )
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
    <div data-fly="notice" className={styles.place}>
      <AnimatePresence>
        {regularToasts.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className={`paper shadow-float ${styles.slip}`}
          >
            <div className={styles.rows}>
              {regularToasts.map((toast) => (
                <NoticeRow key={toast.id} toast={toast} />
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                // 连没显示的重复那几条一起收，不然它们会接着冒出来
                toasts.forEach(({ id, variant }) => variant !== "achievement" && dismissToast(id))
              }
              className={styles.close}
              aria-label="关闭提示"
              title="关闭提示"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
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
