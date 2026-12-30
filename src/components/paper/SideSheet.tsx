"use client";

import React, { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { isPhoneSheet, useSheetSwipe } from "@/hooks/useSheetSwipe";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { songMenuProps, type SongMenuOptions } from "@/lib/songMenu/songMenu";
import type { Song } from "@/types/song";
import styles from "./SideSheet.module.css";

const FOCUSABLE =
  'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]';

interface FrameProps {
  /** 读屏念的名字，也是默认的大标题 */
  title: string;
  onClose: () => void;
  /** 标题右边、「关闭」左边的几个词 */
  actions?: React.ReactNode;
  /** 用别的内容代替大标题那一行（搜索框）；要自己放「关闭」 */
  header?: React.ReactNode;
  footer?: React.ReactNode;
  testId?: string;
  /** 铺满整个窗口的一页，不是侧边的一张 */
  full?: boolean;
  children: React.ReactNode;
}

interface SideSheetProps extends FrameProps {
  isOpen: boolean;
  width?: number;
}

function Frame({
  title,
  onClose,
  actions,
  header,
  footer,
  testId,
  full,
  children,
  isOpenRef,
}: FrameProps & { isOpenRef: React.RefObject<boolean> }) {
  const ref = useRef<HTMLDivElement>(null);
  useSheetSwipe(ref, isOpenRef, onClose);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    const sheet = ref.current;
    const opener = document.activeElement;
    if (sheet && !sheet.contains(opener)) sheet.focus();
    return () => {
      const active = document.activeElement;
      const isLost = !active || active === document.body || sheet?.contains(active);
      if (isLost && opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);

  const keepFocusInside = (event: React.KeyboardEvent) => {
    if (event.key !== "Tab" || !ref.current) return;
    const stops = ref.current.querySelectorAll<HTMLElement>(FOCUSABLE);
    const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
    const active = document.activeElement;
    if (active !== edge && !(event.shiftKey && active === ref.current)) return;
    event.preventDefault();
    (event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
  };

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      data-testid={testId}
      onKeyDown={keepFocusInside}
      className={`paper ${styles.sheet} ${full ? styles.full : ""}`}
    >
      {header ?? (
        <div className={styles.head}>
          <h2 className={styles.title}>{title}</h2>
          {actions && <div className={styles.acts}>{actions}</div>}
          <button
            type="button"
            title="关闭（Esc）"
            onClick={onClose}
            className={`${styles.word} ${styles.close}`}
          >
            关闭
          </button>
        </div>
      )}
      {children}
      {footer && <div className={styles.foot}>{footer}</div>}
    </div>
  );
}

/** 常用面板共用的纸：从右边滑进来，点旁边、按 Esc 或用手指划走都能收回；手机上从下面升起，占满整屏 */
export function SideSheet({ isOpen, width = 560, ...frame }: SideSheetProps) {
  const isOpenRef = useRef(isOpen);
  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);
  const away = isPhoneSheet() ? { x: 0, y: "105%" } : { x: "105%", y: 0 };
  const isStill =
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

  return (
    <>
      {isOpen && <div className={styles.back} onClick={frame.onClose} aria-hidden="true" />}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            className={styles.slot}
            style={{ "--sheet-width": frame.full ? "100vw" : `${width}px` } as React.CSSProperties}
            initial={away}
            animate={{ x: 0, y: 0 }}
            exit={away}
            transition={isStill ? { duration: 0 } : { duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <Frame {...frame} isOpenRef={isOpenRef} />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

interface BarSliderProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  /** 右边显示的数 */
  display: React.ReactNode;
  onChange: (value: number) => void;
}

/** 和播放进度条同一条粗横线。透明的原生滑块负责拖动、键盘和读屏 */
export function BarSlider({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  display,
  onChange,
}: BarSliderProps) {
  const percent = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  return (
    <div data-setting className={styles.slider}>
      <span>{label}</span>
      <div className={styles.bar}>
        <div className={styles.fill} style={{ width: `${percent}%` }} />
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(event) => onChange(Number(event.currentTarget.value))}
        />
      </div>
      <span>{display}</span>
    </div>
  );
}

interface SwitchRowProps {
  label: string;
  note?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

export function SwitchRow({ label, note, checked, disabled, onChange }: SwitchRowProps) {
  return (
    <div data-setting className={styles.row}>
      <div className={styles.text}>
        <b className={styles.name}>{label}</b>
        {note && <span className={styles.note}>{note}</span>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={styles.switch}
      />
    </div>
  );
}

interface SongRowProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  note: React.ReactNode;
  cover?: string;
  /** 代替封面放在最左边的东西（一叠封面） */
  lead?: React.ReactNode;
  /** 没有封面的一行（歌词、备份、规则） */
  noCover?: boolean;
  /** 正在用的那一行 */
  current?: boolean;
  /** 最左边的序号或时间 */
  number?: React.ReactNode;
  /** 平时右边的字，一般是时长 */
  meta?: React.ReactNode;
  /** 移上去时换成的几个词 */
  tools?: React.ReactNode;
  /** 这一行是哪首歌：给了就有右键菜单 */
  song?: Song;
  menu?: SongMenuOptions;
}

/** 一首歌一行。整行可点；键盘走到歌名上按回车是一样的 */
export function SongRow({
  title,
  note,
  cover,
  lead,
  noCover,
  current,
  number,
  meta,
  tools,
  song,
  menu,
  ...rest
}: SongRowProps) {
  return (
    <div
      {...(song && songMenuProps(song, menu))}
      {...rest}
      data-list-row={rest.onClick ? "" : undefined}
      aria-current={current || undefined}
      className={`${styles.row} ${styles.song} ${rest.onClick ? "" : styles.still}`}
    >
      {number !== undefined && <span className={styles.number}>{number}</span>}
      {lead}
      {!noCover && !lead && (
        <span className={styles.cover}>
          <CoverImage
            src={cover?.trim()}
            alt={title}
            size="sm"
            sizes="50px"
            className="object-cover"
          />
        </span>
      )}
      <div className={styles.text}>
        {rest.onClick ? (
          <button type="button" data-row-main className={styles.name} title={title}>
            {title}
          </button>
        ) : (
          <b className={styles.name} title={title}>
            {title}
          </b>
        )}
        <span className={styles.note}>{note}</span>
      </div>
      {meta && <span className={styles.meta}>{meta}</span>}
      {tools && (
        <div className={styles.tools} onClick={(event) => event.stopPropagation()}>
          {tools}
        </div>
      )}
    </div>
  );
}

/** 一段正在进行的事：说明、百分比和一条横线 */
export function ProgressLine({ label, percent }: { label: string; percent: number }) {
  const value = Math.round(Math.max(0, Math.min(100, percent)));
  return (
    <div className={styles.progress}>
      <span>{label}</span>
      <span>{value}%</span>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={100}
        className={styles.track}
      >
        <div style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

/** 一个能点的词 */
export function Word({ className = "", ...props }: React.ComponentProps<"button">) {
  return <button type="button" {...props} className={`${styles.word} ${className}`} />;
}

/** 曲库里多位歌手用分号隔开，显示时换成顿号 */
export const formatArtist = (artist?: string) => (artist || "未知歌手").replace(/;/g, "、");

export { styles as sheetStyles };
