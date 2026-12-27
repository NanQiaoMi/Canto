"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import { Button, surfaceClassName } from "@/components/ui/base";
import { KeyboardShortcutsSettings } from "@/components/settings/KeyboardShortcutsSettings";
import { useKeyboardShortcutsStore } from "@/store/keyboardShortcutsStore";

interface KeyboardShortcutsHelpProps {
  isOpen: boolean;
  onClose: () => void;
}

export const KeyboardShortcutsHelp: React.FC<KeyboardShortcutsHelpProps> = ({
  isOpen,
  onClose,
}) => {
  const defaults = useKeyboardShortcutsStore((state) => state.defaults);
  const getBinding = useKeyboardShortcutsStore((state) => state.getBinding);

  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (isEditing) setIsEditing(false);
        else onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isEditing, onClose]);

  if (!isOpen) return null;
  if (isEditing) return <KeyboardShortcutsSettings isOpen onClose={() => setIsEditing(false)} />;

  const shortcuts = defaults.map((d) => ({
    id: d.id,
    key: getBinding(d.id).join(" / ") || "未设置",
    action: d.description,
    category: d.category,
  }));

  const categories = Array.from(new Set(shortcuts.map((s) => s.category)));

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="键盘快捷键"
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.96, opacity: 0 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        className={`${surfaceClassName("float")} relative w-full max-w-2xl overflow-hidden text-fg`}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-line">
          <h2 className="text-title font-semibold text-fg">键盘快捷键</h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="关闭"
            icon={<X className="w-4 h-4" />}
          />
        </div>

        <div className="p-6 space-y-6 max-h-[60vh] overflow-y-auto custom-scrollbar min-h-0">
          {categories.map((cat) => {
            const catShortcuts = shortcuts.filter((s) => s.category === cat);
            if (catShortcuts.length === 0) return null;
            return (
              <div key={cat}>
                <h3 className="text-caption font-semibold text-fg-tertiary mb-3 uppercase tracking-wider">
                  {cat}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {catShortcuts.map((shortcut) => (
                    <div
                      key={shortcut.id}
                      className="flex items-center justify-between py-2 px-3 bg-surface-content border border-line rounded-card"
                    >
                      <span className="text-body text-fg-secondary">{shortcut.action}</span>
                      <kbd className="px-2 py-0.5 bg-white/[0.06] border border-line rounded-control text-fg text-caption font-mono shrink-0">
                        {shortcut.key}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-4 px-6 py-3 border-t border-line">
          <p className="text-fg-tertiary text-caption">按住 Shift 键可进行大幅度调节</p>
          <Button variant="secondary" size="sm" onClick={() => setIsEditing(true)}>
            自定义快捷键
          </Button>
        </div>
      </motion.div>
    </motion.div>
  );
};
