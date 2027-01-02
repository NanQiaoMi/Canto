/**
 * S6-6a: toast 域唯一 owner（transient，不持久化）。
 * S6-8b：成就 toast 并入本 store（variant="achievement" + achievement 载荷）。
 * PR-8：新增显式 kind，不再靠 emoji 前缀推断 toast 类型。
 * 兼容：uiStore 仍保留 showToast/removeToast deprecated 转发器，状态读取走 useToastStore。
 */
import { create } from "zustand";
import { keepRecent } from "@/lib/toast/keepRecent";
import type { ToastAction, ToastKind } from "@/lib/toast/toastFormat";

export type ToastType = "success" | "error" | "info" | "warning";

/** S6-8b：variant 区分来源；achievement 在顶栏的 AwardNote，其余走 GlassToast。 */
export type ToastVariant = "toast" | "achievement";

/** 成就 toast 的最小载荷（结构兼容 statsAchievementsStore 的 Achievement）。 */
export interface AchievementToastPayload {
  id: string;
  name: string;
  description: string;
  icon: string;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: ToastType;
  duration?: number;
  kind?: ToastKind;
  variant?: ToastVariant;
  achievement?: AchievementToastPayload;
  action?: ToastAction;
}

export interface ToastOptions {
  kind?: ToastKind;
  variant?: ToastVariant;
  achievement?: AchievementToastPayload;
  action?: ToastAction;
}

interface ToastState {
  toasts: ToastMessage[];
  showToast: (message: string, type?: ToastType, duration?: number, options?: ToastOptions) => void;
  dismissToast: (id: string) => void;
  /** 兼容旧名（uiStore.removeToast / GlassToast 旧 import），与 dismissToast 等价。 */
  removeToast: (id: string) => void;
  clearToasts: () => void;
}

export const DEFAULT_TOAST_DURATION = 3000;
/** 同时驻留的 toast 上限；超出时移除最旧的一条。 */
export const MAX_TOASTS = 5;

function createToastId(): string {
  return `toast-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

export const useToastStore = create<ToastState>()((set, get) => ({
  toasts: [],
  showToast: (message, type = "info", duration = DEFAULT_TOAST_DURATION, options) => {
    const id = createToastId();
    const extra: Pick<ToastMessage, "variant" | "achievement" | "kind" | "action"> = {};
    if (options?.kind) extra.kind = options.kind;
    if (options?.variant) extra.variant = options.variant;
    if (options?.achievement) extra.achievement = options.achievement;
    if (options?.action) extra.action = options.action;
    set((state) => ({
      toasts: keepRecent([...state.toasts, { id, message, type, duration, ...extra }], MAX_TOASTS),
    }));

    if (duration > 0) {
      setTimeout(() => {
        get().dismissToast(id);
      }, duration);
    }
  },
  dismissToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((toast) => toast.id !== id),
    }));
  },
  removeToast: (id) => {
    get().dismissToast(id);
  },
  clearToasts: () => set({ toasts: [] }),
}));
