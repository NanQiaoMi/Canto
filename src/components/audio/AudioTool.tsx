"use client";

import React from "react";
import { ProgressLine, Word, sheetStyles } from "@/components/paper/SideSheet";

/** 格式转换、整轨切割、DSD 转换、交叉淡入共用的几种行 */

interface PickRowProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  title: string;
  note: React.ReactNode;
  picked: boolean;
  meta?: React.ReactNode;
}

/** 可以勾选的一行 */
export function PickRow({ title, note, picked, meta, ...rest }: PickRowProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={picked}
      {...rest}
      className={`${sheetStyles.row} ${sheetStyles.song} ${sheetStyles.pick}`}
    >
      <span aria-hidden="true" className={sheetStyles.tick}>
        {picked ? "✓" : ""}
      </span>
      <span className={sheetStyles.text}>
        <b className={sheetStyles.name}>{title}</b>
        <span className={sheetStyles.note}>{note}</span>
      </span>
      {meta && <span className={sheetStyles.meta}>{meta}</span>}
    </button>
  );
}

interface TaskRowProps {
  title: string;
  note: React.ReactNode;
  /** 现在到哪一步了，用一个词说 */
  status: string;
  /** 正在进行时的百分比 */
  percent?: number;
  error?: string;
  onDownload?: () => void;
  onRemove?: () => void;
  removeDisabled?: boolean;
  /** 做完之后还能勾选，再做一次 */
  picked?: boolean;
  onPick?: () => void;
}

/** 一个要处理的文件：名字、进度、做好之后的下载 */
export function TaskRow({
  title,
  note,
  status,
  percent,
  error,
  onDownload,
  onRemove,
  removeDisabled,
  picked,
  onPick,
}: TaskRowProps) {
  return (
    <div className="shrink-0 border-t border-line py-3">
      <div className="flex items-center gap-4">
        {onPick && (
          <button
            type="button"
            role="checkbox"
            aria-checked={picked}
            aria-label={`选 ${title}`}
            onClick={onPick}
          >
            <span aria-hidden="true" className={sheetStyles.tick}>
              {picked ? "✓" : ""}
            </span>
          </button>
        )}
        <div className={sheetStyles.text}>
          <b className={sheetStyles.name} title={title}>
            {title}
          </b>
          <span className={sheetStyles.note}>{note}</span>
        </div>
        {!onDownload && percent === undefined && (
          <span className={error ? "text-danger" : "text-soft"}>{status}</span>
        )}
        {onDownload && (
          <Word aria-label={`下载 ${title}`} onClick={onDownload}>
            下载
          </Word>
        )}
        {onRemove && (
          <Word aria-label={`移除 ${title}`} onClick={onRemove} disabled={removeDisabled}>
            移除
          </Word>
        )}
      </div>
      {percent !== undefined && <ProgressLine label={status} percent={percent} />}
      {error && <p className="mt-1 break-words text-body text-danger">{error}</p>}
    </div>
  );
}

interface SelectRowProps<T extends string | number> {
  label: string;
  note?: string;
  value: T;
  options: readonly (readonly [T, string])[];
  disabled?: boolean;
  onChange: (value: T) => void;
}

/** 左边说是什么，右边一个下拉 */
export function SelectRow<T extends string | number>({
  label,
  note,
  value,
  options,
  disabled,
  onChange,
}: SelectRowProps<T>) {
  return (
    <div className={sheetStyles.row}>
      <div className={sheetStyles.text}>
        <b className={sheetStyles.name}>{label}</b>
        {note && <span className={sheetStyles.note}>{note}</span>}
      </div>
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(event) => {
          const picked = options.find(([id]) => String(id) === event.target.value);
          if (picked) onChange(picked[0]);
        }}
        className={`${sheetStyles.box} ${sheetStyles.select}`}
      >
        {options.map(([id, text]) => (
          <option key={id} value={id}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // 文件较大时，click() 返回后浏览器还在写盘
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
