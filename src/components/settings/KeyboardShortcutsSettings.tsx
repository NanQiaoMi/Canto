"use client";

import React, { useState, useEffect } from "react";
import { useKeyboardShortcutsStore } from "@/store/keyboardShortcutsStore";
import { GlassPanel } from "@/components/shared/Glass";
import { GlassButton } from "@/components/shared/GlassButton";
import { validateShortcutMap } from "@/hooks/useKeyboardShortcuts";

const MODIFIER_KEYS = new Set(["Control", "Shift", "Alt", "Meta", "AltGraph"]);

/** 录制结果必须是一条 "Ctrl+Shift+K" 形式的绑定串；拆成数组会被当成多条独立快捷键。 */
function toShortcutSpec(e: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(e.key) || e.key === "Dead" || e.key === "Process") return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push("Ctrl");
  if (e.shiftKey) parts.push("Shift");
  if (e.altKey) parts.push("Alt");
  parts.push(e.key === " " ? "Space" : e.key.length === 1 ? e.key.toUpperCase() : e.key);
  return parts.join("+");
}

interface KeyboardShortcutsSettingsProps {
  isOpen: boolean;
  onClose: () => void;
}

export const KeyboardShortcutsSettings: React.FC<KeyboardShortcutsSettingsProps> = ({
  isOpen,
  onClose,
}) => {
  const defaults = useKeyboardShortcutsStore((state) => state.defaults);
  const overrides = useKeyboardShortcutsStore((state) => state.overrides);
  const setBinding = useKeyboardShortcutsStore((state) => state.setBinding);
  const resetBinding = useKeyboardShortcutsStore((state) => state.resetBinding);
  const resetAll = useKeyboardShortcutsStore((state) => state.resetAll);
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [pendingSpec, setPendingSpec] = useState<string | null>(null);

  const categories = Array.from(new Set(defaults.map((d) => d.category)));
  const currentShortcutMap: Record<string, string[]> = Object.fromEntries(
    defaults.map((d) => [d.id, overrides.find((o) => o.id === d.id)?.keys ?? d.keys])
  );
  const { valid, conflicts } = validateShortcutMap(
    recordingId && pendingSpec
      ? { ...currentShortcutMap, [recordingId]: [pendingSpec] }
      : currentShortcutMap
  );
  const labelOf = (id: string) => defaults.find((d) => d.id === id)?.label ?? id;

  useEffect(() => {
    if (!recordingId) return;
    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === "Escape") {
        setRecordingId(null);
        setPendingSpec(null);
        return;
      }
      // "+" 是绑定串的分隔符，无法作为按键保存。
      if (e.key === "+") {
        setMessage("不支持使用“+”键");
        return;
      }
      const spec = toShortcutSpec(e);
      if (!spec) return;
      setMessage("");
      setPendingSpec(spec);
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [recordingId]);

  const handleStartRecord = (id: string) => {
    setRecordingId(id);
    setPendingSpec(null);
    setMessage("");
  };

  const handleCancel = () => {
    setRecordingId(null);
    setPendingSpec(null);
    setMessage("");
  };

  const handleConfirm = () => {
    if (!recordingId || !pendingSpec) return;
    const result = setBinding(recordingId, [pendingSpec]);
    handleCancel();
    if (!result.success) setMessage("与以下快捷键冲突：" + result.conflicts.join("、"));
  };

  const isDefault = (id: string) => !overrides.some((o) => o.id === id);

  const formatKeys = (keys: string[]) => keys.join(" / ") || "未设置";

  return (
    <GlassPanel
      position="right"
      size="md"
      isOpen={isOpen}
      onClose={onClose}
      title="快捷键设置"
      headerRight={
        <button
          onClick={resetAll}
          className="text-white/60 hover:text-white text-[13px] px-3 py-1 rounded-full hover:bg-white/10 transition-colors"
        >
          重置全部
        </button>
      }
    >
      <div className="p-3 space-y-4">
        {categories.map((category) => (
          <div key={category}>
            <h3 className="text-white/50 text-xs font-medium uppercase tracking-wider px-2 mb-2">
              {category}
            </h3>
            <div className="space-y-1">
              {defaults
                .filter((d) => d.category === category)
                .map((binding) => {
                  const currentKeys = currentShortcutMap[binding.id];
                  const isRecording = recordingId === binding.id;
                  return (
                    <div
                      key={binding.id}
                      className="flex items-center justify-between py-2 px-3 bg-white/[0.03] rounded-xl"
                    >
                      <div className="flex-1 min-w-0">
                        <span className="text-white/80 text-sm">{binding.label}</span>
                        <p className="text-white/30 text-[11px]">{binding.description}</p>
                      </div>
                      <div className="flex items-center gap-2 ml-3">
                        {isRecording ? (
                          <div className="flex items-center gap-2">
                            <kbd className="px-2.5 py-1 bg-white/20 rounded-lg text-white text-xs font-mono min-w-[60px] text-center">
                              {pendingSpec ?? "请按键…"}
                            </kbd>
                            {pendingSpec && (
                              <GlassButton
                                size="sm"
                                variant="primary"
                                onClick={handleConfirm}
                                disabled={!valid}
                              >
                                确认
                              </GlassButton>
                            )}
                            <GlassButton size="sm" variant="ghost" onClick={handleCancel}>
                              取消
                            </GlassButton>
                          </div>
                        ) : (
                          <>
                            <kbd
                              className={`
                                px-2.5 py-1 rounded-lg text-xs font-mono cursor-pointer
                                transition-colors
                                ${
                                  isDefault(binding.id)
                                    ? "bg-white/10 text-white/70"
                                    : "bg-white/20 text-white"
                                }
                                hover:bg-white/20
                              `}
                              onClick={() => handleStartRecord(binding.id)}
                              title="点击修改快捷键"
                            >
                              {formatKeys(currentKeys)}
                            </kbd>
                            {!isDefault(binding.id) && (
                              <button
                                onClick={() => resetBinding(binding.id)}
                                className="text-white/30 hover:text-white/60 text-[11px] transition-colors"
                              >
                                重置
                              </button>
                            )}
                            <button
                              onClick={() => setBinding(binding.id, [])}
                              className="text-white/30 hover:text-white/60 text-[11px] transition-colors"
                            >
                              清除
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        ))}

        {message && (
          <div className="mx-3 px-3 py-2 bg-red-500/10 border border-red-500/20 rounded-xl">
            <p className="text-red-400 text-xs">{message}</p>
          </div>
        )}
        {!valid && (
          <div className="mx-3 px-3 py-2 bg-amber-500/10 border border-amber-500/20 rounded-xl">
            <p className="text-amber-300 text-xs">
              快捷键冲突：
              {conflicts.map((pair) => pair.map(labelOf).join(" / ")).join("、")}
            </p>
          </div>
        )}
      </div>
    </GlassPanel>
  );
};
