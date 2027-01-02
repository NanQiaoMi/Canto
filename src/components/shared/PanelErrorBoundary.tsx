"use client";

import React, { Component, ErrorInfo, ReactNode } from "react";
import { CrashedPage } from "@/components/layout/CrashedPage";
import { Word, sheetStyles } from "@/components/paper/SideSheet";

interface Props {
  children: ReactNode;
  panelName?: string;
  onClose?: () => void;
  /**
   * 崩溃后静默降级（渲染 null），不弹全屏模态。
   * 用于 toast / 悬浮层这类**非必要** UI：它们挂了不该挡住主界面和播放。
   * 错误仍会经 componentDidCatch 打到 console，开发面板照常可见。
   */
  silent?: boolean;
  /** 包着整个界面：坏了就没有别的可看，铺满整页说清楚 */
  wholePage?: boolean;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * PanelErrorBoundary - Isolates each panel so a crash in one
 * doesn't bring down the entire application.
 *
 * Shows a friendly fallback UI with a retry button instead of
 * crashing the whole page.
 */
export class PanelErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error(
      `[PanelErrorBoundary] ${this.props.panelName || "Unknown"} crashed:`,
      error,
      errorInfo
    );
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  handleClose = () => {
    this.setState({ hasError: false, error: null });
    this.props.onClose?.();
  };

  render() {
    if (this.state.hasError) {
      // 非必要 UI 走静默降级：主界面与播放继续可用
      if (this.props.silent) return null;
      if (this.props.wholePage) {
        return (
          <CrashedPage
            message={this.state.error?.message}
            hint="界面没能画出来，正在放的歌不受影响。重新打开一般就好，歌和歌单都还在。"
          />
        );
      }

      return (
        <div
          role="alert"
          data-testid="panel-error"
          className="fixed inset-y-0 right-0 z-[200] w-[min(560px,100vw)] border-l-[10px] border-field bg-sheet text-ink shadow-float"
        >
          <div className="flex h-full flex-col items-start justify-center gap-4 p-8">
            <h3 className="text-display font-black">这一页出错了</h3>
            <p className="max-w-md text-subhead text-soft">
              {this.props.panelName ? `「${this.props.panelName}」` : "它"}
              没能打开，其他功能和正在放的歌不受影响。
            </p>
            <div className="flex items-center gap-5">
              <button type="button" onClick={this.handleRetry} className={sheetStyles.solid}>
                再试一次
              </button>
              <Word onClick={this.handleClose}>关闭</Word>
            </div>
            <details className="w-full max-w-md text-body text-soft">
              <summary className="cursor-pointer hover:text-ink">查看错误详情</summary>
              <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap border-t border-line pt-2 font-mono text-caption">
                {this.state.error?.message || "没有更多信息"}
              </pre>
            </details>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
