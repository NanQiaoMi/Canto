/** 实心图标：与开屏的粗横线、斜线同一种重量，不用细线图标 */
const PATHS = {
  play: "M6 3.5v17L21 12z",
  pause: "M5 4h5v16H5zM14 4h5v16h-5z",
  next: "M4 4v16l12-8zM17 4h3v16h-3z",
  prev: "M20 4v16L8 12zM4 4h3v16H4z",
  search:
    "M10 2a8 8 0 1 0 4.9 14.3l5.4 5.4 1.9-1.9-5.4-5.4A8 8 0 0 0 10 2zm0 2.7a5.3 5.3 0 1 1 0 10.6 5.3 5.3 0 0 1 0-10.6z",
  heart:
    "M12 21 3.2 12.3a5.6 5.6 0 0 1 0-8 5.7 5.7 0 0 1 8 0l.8.8.8-.8a5.7 5.7 0 0 1 8 0 5.6 5.6 0 0 1 0 8z",
  volume:
    "M3 8.5h4.5L13 3.5v17l-5.5-5H3zM16 7.2l2-1.4a10 10 0 0 1 0 12.4l-2-1.4a7.6 7.6 0 0 0 0-9.6z",
  muted:
    "M3 8.5h4.5L13 3.5v17l-5.5-5H3zM16 9.4 17.4 8l2.1 2.1L21.6 8 23 9.4 20.9 11.5 23 13.6 21.6 15l-2.1-2.1L17.4 15 16 13.6l2.1-2.1z",
  // 播放顺序：直行、回环、回环加一、交叉
  none: "M3 10.5h12V5l7 7-7 7v-5.5H3z",
  all: "M16 1.5 22 6.500l-6 5V8H6v4.500H3V5h13zM8 22.5 2 17.500l6-5V16h10v-4.500h3V19H8z",
  single:
    "M16 1.5 22 6.500l-6 5V8H6v4.500H3V5h13zM8 22.5 2 17.500l6-5V16h1.500v3H8zM15.5 13.500h3V23h-3v-6.500H13.500z",
  shuffle:
    "M2 5h5.200l9 11H18v-3.500l5 5-5 5V19h-3.200l-9-11H2zM18 1.500l5 5-5 5V8h-1.800l-2.3 2.8-1.9-2.400L14.8 5H18zM2 16h3.800l2.3-2.8 1.9 2.400L7.2 19H2z",
  list: "M3 4.5h18v3H3zM3 10.5h18v3H3zM3 16.5h11v3H3z",
} as const;

export type PaperIconName = keyof typeof PATHS;

export function PaperIcon({ name, size = 22 }: { name: PaperIconName; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
