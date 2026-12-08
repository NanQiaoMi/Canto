"use client";

import { Activity, CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { SingleSourceConfig } from "@/types/sourceConfig";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { ErrorBanner } from "@/components/ui/settings";
import { EmptyState, LoadingSkeleton } from "@/components/shared/Glass";
import { Surface, Button } from "@/components/ui/base";
import { CircuitBreakerSection } from "./CircuitBreakerSection";

interface DiagnosticsTabProps {
  sourceList: SingleSourceConfig[];
  isDiagnosing: boolean;
  diagnoseMessage: string | null;
  onRunDiagnose: () => void;
  /** 取消入口。外壳尚未接线（诊断循环在 SourceManagementModal 内），未提供时不渲染取消按钮。 */
  onCancel?: () => void;
  /** 0~1 的确定进度。外壳尚未提供逐单元进度，缺省时渲染不确定态进度条。 */
  progress?: number;
  /** 音源列表拉取中。缺省（undefined）时保持原有渲染，由外壳 Task 10 接线。 */
  loading?: boolean;
  /** 拉取失败文案。缺省时不渲染错误态。 */
  error?: string | null;
  /** 错误态「重试」回调。缺省时按钮仍渲染但为空操作。 */
  onRetry?: () => void;
}

export function DiagnosticsTab({
  sourceList,
  isDiagnosing,
  diagnoseMessage,
  onRunDiagnose,
  onCancel,
  progress,
  loading,
  error,
  onRetry,
}: DiagnosticsTabProps) {
  const resetToDefaults = useSourceConfigStore((state) => state.resetToDefaults);
  const clampedProgress =
    typeof progress === "number" && Number.isFinite(progress)
      ? Math.min(1, Math.max(0, progress))
      : null;
  const percent = clampedProgress === null ? 0 : Math.round(clampedProgress * 100);

  // 非阻断错误横幅：仅提示上游故障，不遮挡网格内的实时健康数据。
  const errorBanner = error ? <ErrorBanner message={error} onRetry={onRetry} /> : null;

  return (
    <>
      {/* TAB 3: 一键健康诊断 */}
      <div className="space-y-4">
        <Surface
          level="content"
          className="p-4 border border-line flex items-center justify-between gap-4"
        >
          <div>
            <h3 className="text-body font-semibold text-fg">多音源全链路健康体检仪</h3>
            <p className="text-caption text-fg-tertiary mt-0.5">
              测试每个音源的实时网络延迟与可用状态
            </p>
          </div>
          <Button
            variant="primary"
            onClick={onRunDiagnose}
            disabled={isDiagnosing}
            icon={<Activity className="w-4 h-4" />}
          >
            {isDiagnosing ? "诊断中..." : "一键全面体检"}
          </Button>
        </Surface>

        {isDiagnosing && (
          <div className="flex items-center gap-3" role="status" aria-live="polite">
            <div
              className="flex-1 h-1 rounded-full bg-white/10 overflow-hidden"
              role="progressbar"
              aria-label="体检进度"
              aria-valuemin={0}
              aria-valuemax={100}
              {...(clampedProgress === null ? {} : { "aria-valuenow": percent })}
            >
              <div
                className={`h-full bg-emphasis ${
                  clampedProgress === null ? "w-full" : "transition-[width] duration-200"
                }`}
                style={clampedProgress === null ? undefined : { width: `${percent}%` }}
              />
            </div>
            {clampedProgress !== null && (
              <span className="text-caption tabular-nums text-fg-secondary">{percent}%</span>
            )}
            {onCancel && (
              <Button variant="ghost" size="sm" onClick={onCancel}>
                取消
              </Button>
            )}
          </div>
        )}

        {diagnoseMessage && (
          <div className="text-caption text-fg-secondary px-1">{diagnoseMessage}</div>
        )}

        {/* 三态分派（优先级 loading > 横幅 + （空态 | 网格））。
            顶部标题与进度条保留，仅替换音源网格，保证 Task 7 的进度条逻辑不受影响。
            错误不再阻断：横幅可与空态或正常网格同时出现。 */}
        {loading ? (
          <div data-skeleton="true" className="space-y-3">
            <LoadingSkeleton count={4} variant="card" />
          </div>
        ) : (
          <>
            {errorBanner}
            {sourceList.length === 0 ? (
              <EmptyState
                title="还没有可诊断的音源"
                description="恢复默认配置后即可对 7 大平台通道做全链路健康体检"
                actionLabel="恢复默认"
                onAction={resetToDefaults}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {sourceList.map((src) => {
                  const health = src.health || { status: "untested", latencyMs: 0 };
                  const isNormal = health.status === "normal";
                  const isDegraded = health.status === "degraded";
                  const isError = health.status === "error";

                  return (
                    <Surface
                      key={src.id}
                      level="content"
                      className="p-3.5 border border-line flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            isNormal
                              ? "bg-emphasis"
                              : isDegraded
                                ? "bg-warning"
                                : isError
                                  ? "bg-danger"
                                  : "bg-white/25"
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-body font-medium text-fg truncate">{src.name}</div>
                          <div className="text-caption text-fg-tertiary truncate">
                            {health.message || "就绪"}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {health.latencyMs > 0 && (
                          <span className="font-mono text-caption text-fg-secondary">
                            {health.latencyMs} ms
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-control text-caption font-medium border border-line bg-surface-base flex items-center gap-1 ${
                            isNormal
                              ? "text-fg"
                              : isDegraded
                                ? "text-warning"
                                : isError
                                  ? "text-danger"
                                  : "text-fg-tertiary"
                          }`}
                        >
                          {isNormal && <CheckCircle2 className="w-3 h-3" />}
                          {isDegraded && <AlertTriangle className="w-3 h-3" />}
                          {isError && <XCircle className="w-3 h-3" />}
                          {isNormal ? "优质" : isDegraded ? "良好" : isError ? "异常" : "未测试"}
                        </span>
                      </div>
                    </Surface>
                  );
                })}
              </div>
            )}
            <CircuitBreakerSection />
          </>
        )}
      </div>
    </>
  );
}
