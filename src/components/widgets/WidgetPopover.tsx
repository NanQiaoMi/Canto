"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";

/** 播放页操作行里圆形按钮的统一样式 */
export const WIDGET_BUTTON_CLASS =
  "w-11 h-11 shrink-0 rounded-full flex items-center justify-center border border-line-strong bg-surface-float backdrop-blur-glass shadow-raise hover:shadow-float text-fg-secondary transition-all hover:text-fg hover:border-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60";

const EDGE = 16;
const GAP = 12;

interface WidgetPopoverProps {
  /** 触发按钮；null 表示收起 */
  anchor: HTMLElement | null;
  label: string;
  width: number;
  /** 预留高度，用来判断按钮上方放不放得下 */
  height: number;
  onClose: () => void;
  children: React.ReactNode;
}

const PopoverBody: React.FC<WidgetPopoverProps & { anchor: HTMLElement }> = ({
  anchor,
  label,
  width,
  height,
  onClose,
  children,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  // 打开时算一次；窗口大小变化直接收起，不追着重排
  const [position] = useState(() => {
    const rect = anchor.getBoundingClientRect();
    const panelWidth = Math.min(width, window.innerWidth - EDGE * 2);
    return {
      width: panelWidth,
      left: Math.max(EDGE, Math.min(rect.left, window.innerWidth - panelWidth - EDGE)),
      bottom: Math.max(
        EDGE,
        Math.min(window.innerHeight - rect.top + GAP, window.innerHeight - height - EDGE)
      ),
    };
  });

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!ref.current?.contains(target) && !anchor.contains(target)) onClose();
    };
    // 捕获阶段截断，避免同一次 Esc 又被全局快捷键当成「返回首页」
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
      anchor.focus();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onClose);
    };
  }, [anchor, onClose]);

  return (
    <motion.div
      ref={ref}
      role="dialog"
      aria-label={label}
      data-widget-popover
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="fixed z-[90] overflow-y-auto rounded-float border border-line-strong bg-surface-base/95 p-4 text-fg shadow-float"
      style={{ ...position, maxHeight: `calc(100dvh - ${EDGE * 2}px)` }}
    >
      {children}
    </motion.div>
  );
};

/** 从操作行按钮上方弹出的小面板；挂到 body，避免被播放页的裁切和变换影响定位 */
export const WidgetPopover: React.FC<WidgetPopoverProps> = (props) => {
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {props.anchor && <PopoverBody key="body" {...props} anchor={props.anchor} />}
    </AnimatePresence>,
    document.body
  );
};
