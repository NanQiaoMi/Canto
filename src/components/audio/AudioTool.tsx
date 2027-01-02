"use client";

import React from "react";
import { Word, sheetStyles } from "@/components/paper/SideSheet";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { EngravedDisc } from "./ToolStage";
import styles from "./AudioTools.module.css";

/** 格式转换、整轨切割、DSD 转换、交叉淡入共用的几种行 */

interface PickRowProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  title: string;
  note: React.ReactNode;
  picked: boolean;
  meta?: React.ReactNode;
  /** 给了就带封面，空字符串是没有封面的歌 */
  cover?: string;
}

/** 可以勾选的一行 */
export function PickRow({ title, note, picked, meta, cover, ...rest }: PickRowProps) {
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
      {cover !== undefined && (
        <span className={sheetStyles.cover}>
          <CoverImage src={cover.trim()} alt="" size="sm" sizes="50px" className="object-cover" />
        </span>
      )}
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
  state: "waiting" | "running" | "done" | "failed";
  /** 现在到哪一步了，用一个词说 */
  status: string;
  /** 正在进行时的百分比 */
  percent?: number;
  error?: string;
  onDownload?: () => void;
  onListen?: () => void;
  isListening?: boolean;
  onStop?: () => void;
  /** 没做成的再来一次 */
  onRetry?: () => void;
  onRemove?: () => void;
  removeDisabled?: boolean;
  /** 做完之后还能勾选，再做一次 */
  picked?: boolean;
  onPick?: () => void;
  /** 别的词，放在最前面 */
  children?: React.ReactNode;
}

/** 一个要处理的文件：左边的唱片刻到哪里就是做到哪里 */
export function TaskRow({
  title,
  note,
  state,
  status,
  percent = 0,
  error,
  onDownload,
  onListen,
  isListening,
  onStop,
  onRetry,
  onRemove,
  removeDisabled,
  picked,
  onPick,
  children,
}: TaskRowProps) {
  const isRunning = state === "running";
  return (
    <div className={styles.task} data-state={state}>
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
      <EngravedDisc
        small
        percent={state === "done" ? 100 : isRunning ? percent : 0}
        label={isRunning ? `${title}，${status}` : undefined}
      />
      <div className={sheetStyles.text}>
        <b className={sheetStyles.name} title={title}>
          {title}
        </b>
        <span className={sheetStyles.note}>
          {note}，{status}
          {isRunning && ` ${Math.round(percent)}%`}
        </span>
      </div>
      <div className={styles.taskWords}>
        {children}
        {onListen && (
          <Word
            aria-label={isListening ? `停止试听 ${title}` : `试听 ${title}`}
            aria-pressed={isListening}
            onClick={onListen}
          >
            {isListening ? "别放了" : "听一下"}
          </Word>
        )}
        {onDownload && (
          <Word aria-label={`下载 ${title}`} onClick={onDownload}>
            下载
          </Word>
        )}
        {onStop && (
          <Word aria-label={`停下 ${title}`} onClick={onStop}>
            停下
          </Word>
        )}
        {onRetry && (
          <Word aria-label={`重试 ${title}`} onClick={onRetry}>
            再试一次
          </Word>
        )}
        {onRemove && (
          <Word aria-label={`移除 ${title}`} onClick={onRemove} disabled={removeDisabled}>
            移除
          </Word>
        )}
      </div>
      {error && <p className={styles.reason}>{error}</p>}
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
    <div data-setting className={sheetStyles.row}>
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

/** 同时发起的下载浏览器会丢掉，隔一下再下一个 */
export async function saveBlobs(files: readonly { blob: Blob; name: string }[]) {
  for (const { blob, name } of files) {
    saveBlob(blob, name);
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}
