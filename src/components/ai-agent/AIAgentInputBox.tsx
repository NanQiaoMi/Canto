"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Word, sheetStyles } from "@/components/paper/SideSheet";
import { QUICK_PROMPTS } from "./prompts";

export interface AIAgentInputBoxProps {
  isProcessing: boolean;
  onSend: (text: string) => void;
  onAbort: () => void;
  disabled?: boolean;
  /** 开聊以后才放几个现成的问法，第一屏里已经有了 */
  showPrompts?: boolean;
}

export const AIAgentInputBox: React.FC<AIAgentInputBoxProps> = React.memo(
  ({ isProcessing, onSend, onAbort, disabled = false, showPrompts = false }) => {
    const [value, setValue] = useState("");
    const inputRef = useRef<HTMLTextAreaElement | null>(null);

    const send = useCallback(() => {
      const text = value.trim();
      if (!text || isProcessing || disabled) return;
      setValue("");
      if (inputRef.current) inputRef.current.style.height = "auto";
      onSend(text);
    }, [value, isProcessing, disabled, onSend]);

    useEffect(() => {
      inputRef.current?.focus();
    }, []);

    return (
      <div className="shrink-0 pb-6 pt-3">
        {showPrompts && (
          <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-body">
            {QUICK_PROMPTS.map(([name, prompt]) => (
              <Word key={name} disabled={isProcessing || disabled} onClick={() => onSend(prompt)}>
                {name}
              </Word>
            ))}
          </div>
        )}
        <div className="flex items-end gap-4">
          <textarea
            ref={inputRef}
            rows={1}
            value={value}
            disabled={disabled}
            aria-label="想听什么"
            placeholder={disabled ? "先设置好 AI 才能用" : "歌名、一句歌词，或想要的感觉"}
            onChange={(event) => {
              setValue(event.target.value);
              event.target.style.height = "auto";
              event.target.style.height = `${Math.min(event.target.scrollHeight, 120)}px`;
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              send();
            }}
            className={`${sheetStyles.box} max-h-[120px] resize-none`}
          />
          {isProcessing ? (
            <button type="button" className={sheetStyles.solid} onClick={onAbort}>
              停下
            </button>
          ) : (
            <button
              type="button"
              className={sheetStyles.solid}
              disabled={!value.trim() || disabled}
              onClick={send}
            >
              发送
            </button>
          )}
        </div>
        <p className="mt-2 text-body text-soft">按回车发送，Shift 加回车换行</p>
      </div>
    );
  }
);

AIAgentInputBox.displayName = "AIAgentInputBox";
