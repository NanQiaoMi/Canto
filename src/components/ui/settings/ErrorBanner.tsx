import React from "react";

export interface ErrorBannerProps {
  /** 面向用户的失败原因。 */
  message: string;
  /** 「重试」回调。缺省时不渲染重试按钮。 */
  onRetry?: () => void;
  /** 额外动作按钮（如音源矩阵页的「恢复默认」），渲染在重试按钮之后。 */
  children?: React.ReactNode;
}

/**
 * 音源管理各 Tab 共用的「非阻断」错误横幅。
 *
 * 刻意不做成整块错误页：上游同步失败时，本地 store 里已有的音源/脚本/缓存数据
 * 仍然可用，横幅只挂在正常内容之上补充提示，不替换内容。
 */
export function ErrorBanner({ message, onRetry, children }: ErrorBannerProps) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-l-4 border-danger py-2 pl-4">
      <span className="text-body text-danger">{message}</span>
      <div className="flex shrink-0 items-center gap-3">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="h-7 rounded-control border border-line-strong px-3 text-caption font-bold text-fg transition-colors hover:bg-fg/[0.06]"
          >
            重试
          </button>
        )}
        {children}
      </div>
    </div>
  );
}
