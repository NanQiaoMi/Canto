"use client";

import { useCallback, useState } from "react";
import { RotateCcw, ShieldAlert } from "lucide-react";
import {
  getCircuitCoolingEntries,
  resetAllCircuitEntries,
  resetCircuitEntry,
  type CircuitCoolingEntry,
} from "@/services/resolver/circuitDiagnostics";

export function CircuitBreakerSection() {
  const [entries, setEntries] = useState<CircuitCoolingEntry[]>(() => getCircuitCoolingEntries());
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleRefresh = useCallback(() => {
    setEntries(getCircuitCoolingEntries());
    setFeedback(null);
  }, []);

  const handleResetOne = useCallback((entry: CircuitCoolingEntry) => {
    resetCircuitEntry(entry.id);
    setEntries(getCircuitCoolingEntries());
    setFeedback(`已解除 ${entry.host} 的熔断冷却`);
  }, []);

  const handleResetAll = useCallback(() => {
    resetAllCircuitEntries();
    setEntries(getCircuitCoolingEntries());
    setFeedback("已重置全部熔断冷却记录");
  }, []);

  return (
    <section
      data-testid="circuit-breaker-section"
      className="space-y-3 rounded-card border border-line bg-surface-content p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="h-4 w-4 shrink-0 text-fg-secondary" />
          <div>
            <h4 className="text-body font-medium text-fg">熔断冷却状态</h4>
            <p className="text-caption text-fg-tertiary">
              查看当前触发熔断冷却的音源端点，可按端点解除或全部重置
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            className="rounded-control border border-line px-2.5 py-1 text-caption text-fg-secondary transition-colors hover:bg-white/[0.06] hover:text-fg"
          >
            刷新状态
          </button>
          <button
            type="button"
            onClick={handleResetAll}
            disabled={entries.length === 0}
            className="inline-flex items-center gap-1 rounded-control border border-line px-2.5 py-1 text-caption text-fg transition-colors hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>全部重置</span>
          </button>
        </div>
      </div>

      {feedback && (
        <p role="status" className="text-caption text-fg-secondary">
          {feedback}
        </p>
      )}

      {entries.length === 0 ? (
        <p className="text-caption text-fg-tertiary">当前没有处于熔断冷却的音源端点</p>
      ) : (
        <div className="divide-y divide-line rounded-control border border-line">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-mono text-caption text-fg">{entry.host}</span>
                  <span
                    className={
                      entry.state === "open"
                        ? "text-caption text-danger"
                        : "text-caption text-warning"
                    }
                  >
                    {entry.state === "open"
                      ? `熔断冷却中 · ${entry.remainingSeconds}s`
                      : "半开探测"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-caption text-fg-tertiary">
                  <span>连续失败 {entry.failures} 次</span>
                  {entry.lastErrorReason && <span>原因：{entry.lastErrorReason}</span>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleResetOne(entry)}
                className="shrink-0 rounded-control border border-line px-2.5 py-1 text-caption text-fg transition-colors hover:bg-white/[0.06]"
              >
                解除熔断
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
