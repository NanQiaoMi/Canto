import React from "react";

export type SurfaceLevel = "base" | "content" | "float";

export interface SurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  /**
   * 表面层级（见 docs/nbl/DESIGN.md §2）：
   * - base：页面背景，实色，不模糊；
   * - content：列表、卡片，面板色，实色；
   * - float：面板、弹窗、播放条、toast——只有它有阴影。
   */
  level?: SurfaceLevel;
  /** 渲染的标签，默认 div。 */
  as?: "div" | "section" | "aside" | "header" | "footer" | "nav";
}

const LEVEL_CLASS: Record<SurfaceLevel, string> = {
  base: "bg-surface-base",
  content: "rounded-card border border-line bg-surface-content shadow-raise",
  float: "rounded-float border border-line-strong bg-surface-float shadow-float",
};

export function surfaceClassName(level: SurfaceLevel = "content"): string {
  return LEVEL_CLASS[level];
}

export function Surface({
  level = "content",
  as: Tag = "div",
  className,
  children,
  ...rest
}: SurfaceProps) {
  return (
    <Tag
      data-surface={level}
      className={[LEVEL_CLASS[level], className].filter(Boolean).join(" ")}
      {...rest}
    >
      {children}
    </Tag>
  );
}
