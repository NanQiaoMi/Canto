"use client";

import { useCallback, useState } from "react";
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
    setFeedback(`已恢复 ${entry.host}`);
  }, []);

  const handleResetAll = useCallback(() => {
    resetAllCircuitEntries();
    setEntries(getCircuitCoolingEntries());
    setFeedback("已经全部恢复");
  }, []);

  return (
    <section data-testid="circuit-breaker-section" className="space-y-3 border-t border-line pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div>
            <h4 className="text-title font-bold text-fg">暂时停用的音源</h4>
            <p className="text-body text-fg-tertiary">
              连着失败几次会先歇一会儿，也可以现在就放它回来
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            className="rounded-control border border-line px-2.5 py-1 text-body text-fg-secondary transition-colors hover:bg-fg/[0.06] hover:text-fg"
          >
            刷新
          </button>
          <button
            type="button"
            onClick={handleResetAll}
            disabled={entries.length === 0}
            className="inline-flex items-center gap-1 rounded-control border border-line px-2.5 py-1 text-body text-fg transition-colors hover:bg-fg/[0.06] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>全部恢复</span>
          </button>
        </div>
      </div>

      {feedback && (
        <p role="status" className="text-body text-fg-secondary">
          {feedback}
        </p>
      )}

      {entries.length === 0 ? (
        <p className="text-body text-fg-tertiary">现在没有停用的音源。</p>
      ) : (
        <div className="divide-y divide-line border-y border-line">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-mono text-body text-fg">{entry.host}</span>
                  <span
                    className={
                      entry.state === "open" ? "text-body text-danger" : "text-body text-warning"
                    }
                  >
                    {entry.state === "open"
                      ? `停用中，还剩 ${entry.remainingSeconds} 秒`
                      : "正在试着恢复"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-body text-fg-tertiary">
                  <span>连续失败 {entry.failures} 次</span>
                  {entry.lastErrorReason && <span>原因：{entry.lastErrorReason}</span>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleResetOne(entry)}
                className="shrink-0 rounded-control border border-line px-2.5 py-1 text-body text-fg transition-colors hover:bg-fg/[0.06]"
              >
                恢复
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
