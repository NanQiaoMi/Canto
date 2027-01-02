"use client";

import React, { useState } from "react";
import { useIsTouch } from "@/hooks/useIsTouch";
import { sheetStyles } from "./SideSheet";

interface FileDropProps {
  title: string;
  /** 要的是哪种文件，例如「.json 文件」。怎么选按设备写：手机上没有拖这回事 */
  files: string;
  note: string;
  /** 给系统的选文件窗口用，例如 ".m3u,.pls" */
  accept: string;
  /** 读屏用的名字 */
  label: string;
  disabled?: boolean;
  onFile: (file: File) => void;
}

/** 把一个文件拖进来，或者点一下来选。认不认得由接的人说 */
export function FileDrop({ title, files, note, accept, label, disabled, onFile }: FileDropProps) {
  const [isOver, setIsOver] = useState(false);
  const isTouch = useIsTouch();
  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setIsOver(!disabled);
      }}
      onDragLeave={() => setIsOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setIsOver(false);
        const file = event.dataTransfer.files[0];
        if (file && !disabled) onFile(file);
      }}
      className={`group relative mt-2 flex flex-none flex-wrap items-center justify-between gap-4 border-2 border-dashed p-5 focus-within:border-spot ${
        isOver ? "border-spot" : "border-ink/40"
      }`}
    >
      <div className="min-w-0 flex-1 basis-56">
        <b className={sheetStyles.name}>{title}</b>
        <span className="block text-soft">
          {isTouch ? `选一个 ${files}` : `把 ${files}拖到这里，或者点一下来选`}。{note}
        </span>
      </div>
      <span className="font-bold underline decoration-2 underline-offset-8 group-hover:text-spot">
        选文件
      </span>
      <input
        type="file"
        accept={accept}
        aria-label={label}
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // 同一个文件改过之后还能再选一次
          event.target.value = "";
          if (file) onFile(file);
        }}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  );
}
