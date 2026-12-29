"use client";

import React, { useState, useEffect, useRef } from "react";
import { useKeyboardShortcutsStore } from "@/store/keyboardShortcutsStore";
import { Word, sheetStyles } from "@/components/paper/SideSheet";
import { KeyboardMap } from "@/components/settings/KeyboardMap";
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

const KEY_NAMES: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Space: "空格",
  Escape: "Esc",
  Backspace: "退格",
  Enter: "回车",
};
const showKeys = (spec: string) =>
  spec.replace(
    /Arrow(?:Left|Right|Up|Down)|Space|Escape|Backspace|Enter/g,
    (key) => KEY_NAMES[key]
  );

/** 全部快捷键，按键本身可以点，点了就能改 */
export const KeyboardShortcutsSettings: React.FC = () => {
  const defaults = useKeyboardShortcutsStore((state) => state.defaults);
  const overrides = useKeyboardShortcutsStore((state) => state.overrides);
  const setBinding = useKeyboardShortcutsStore((state) => state.setBinding);
  const resetBinding = useKeyboardShortcutsStore((state) => state.resetBinding);
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [pendingSpec, setPendingSpec] = useState<string | null>(null);
  /** 在键盘上点到的、和正指着的那一行 */
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pointedId, setPointedId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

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
        setMessage("「+」键不能用来做快捷键");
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

  const litId = recordingId ?? pointedId ?? selectedId;
  const lit = pendingSpec ? [pendingSpec] : litId ? currentShortcutMap[litId] : [];

  const showRow = (id: string) => {
    handleCancel();
    setSelectedId(id);
    listRef.current?.querySelector(`[data-binding="${id}"]`)?.scrollIntoView?.({ block: "center" });
  };

  const handleStartRecord = (id: string) => {
    setSelectedId(id);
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
    if (!result.success) setMessage("和这些快捷键重了：" + result.conflicts.join("、"));
  };

  const isDefault = (id: string) => !overrides.some((o) => o.id === id);

  const formatKeys = (keys: string[]) => keys.map(showKeys).join(" / ") || "没有设";

  return (
    <>
      {(message || !valid) && (
        <p role="alert" className={`${sheetStyles.notice} mt-4 text-danger`}>
          {message ||
            `快捷键重了：${conflicts.map((pair) => pair.map(labelOf).join("和")).join("；")}`}
        </p>
      )}
      <KeyboardMap
        bindings={currentShortcutMap}
        lit={lit}
        labelOf={labelOf}
        showKeys={showKeys}
        onPick={showRow}
      />
      <div
        ref={listRef}
        className={`${sheetStyles.body} custom-scrollbar pb-6`}
        onPointerLeave={() => setPointedId(null)}
      >
        {categories.map((category) => (
          <section key={category}>
            <h3 className={sheetStyles.group}>{category}</h3>
            {defaults
              .filter((d) => d.category === category)
              .map((binding) => {
                const isRecording = recordingId === binding.id;
                const isSelected = selectedId === binding.id;
                const canDrop = currentShortcutMap[binding.id].length > 0;
                const dropWord = (
                  <Word
                    aria-label={`不要${binding.label}的快捷键`}
                    onClick={() => {
                      handleCancel();
                      setBinding(binding.id, []);
                    }}
                  >
                    不要
                  </Word>
                );
                return (
                  <div
                    key={binding.id}
                    data-binding={binding.id}
                    aria-current={isSelected || undefined}
                    onPointerEnter={() => setPointedId(binding.id)}
                    className={`${sheetStyles.row} flex-wrap py-3 ${isSelected ? "bg-ink/[0.07] px-3" : ""}`}
                  >
                    <div className={sheetStyles.text}>
                      <b className={sheetStyles.name}>{binding.label}</b>
                      {binding.description !== binding.label && (
                        <span className={sheetStyles.note}>{binding.description}</span>
                      )}
                    </div>
                    <div className={`${sheetStyles.acts} items-center justify-end`}>
                      {isRecording ? (
                        <>
                          <kbd className="bg-ink px-3 py-1 font-sans font-bold text-sheet">
                            {pendingSpec ? showKeys(pendingSpec) : "按下新的键"}
                          </kbd>
                          {pendingSpec && (
                            <Word onClick={handleConfirm} disabled={!valid}>
                              就用它
                            </Word>
                          )}
                          {canDrop && dropWord}
                          <Word onClick={handleCancel}>不改了</Word>
                        </>
                      ) : (
                        <>
                          {!isDefault(binding.id) && (
                            <Word
                              aria-label={`${binding.label}恢复默认`}
                              onClick={() => resetBinding(binding.id)}
                            >
                              恢复默认
                            </Word>
                          )}
                          {isSelected && canDrop && dropWord}
                          <button
                            type="button"
                            title="点一下改成别的键"
                            onClick={() => handleStartRecord(binding.id)}
                            className="hover:text-spot"
                          >
                            <kbd
                              className={`block border-2 border-current px-3 py-1 font-sans ${
                                isDefault(binding.id) ? "" : "font-bold text-spot"
                              }`}
                            >
                              {formatKeys(currentShortcutMap[binding.id])}
                            </kbd>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
          </section>
        ))}
      </div>
    </>
  );
};
