"use client";

import { useState } from "react";
import { Word, sheetStyles } from "@/components/paper/SideSheet";
import {
  getCircuitCoolingEntries,
  resetAllCircuitEntries,
  resetCircuitEntry,
} from "@/services/resolver/circuitDiagnostics";

/** 连着失败几次、暂时歇着的地址。一个都没有就不占地方 */
export function CircuitBreakerSection() {
  const [entries, setEntries] = useState(getCircuitCoolingEntries);
  const [feedback, setFeedback] = useState<string | null>(null);

  const refresh = (said: string | null) => {
    setEntries(getCircuitCoolingEntries());
    setFeedback(said);
  };

  if (entries.length === 0 && !feedback) return null;
  return (
    <section data-testid="circuit-breaker-section" aria-label="暂时歇着的">
      <h3 className={sheetStyles.group}>暂时歇着的</h3>
      <div className={`${sheetStyles.sub} mb-3 mt-0`}>
        <span role="status">{feedback ?? "连着失败几次会先歇一会儿，也可以现在就放它回来"}</span>
        <div className={sheetStyles.acts}>
          <Word onClick={() => refresh(null)}>刷新</Word>
          {entries.length > 0 && (
            <Word
              onClick={() => {
                resetAllCircuitEntries();
                refresh("已经全部恢复");
              }}
            >
              全部恢复
            </Word>
          )}
        </div>
      </div>
      {entries.map((entry) => (
        <div key={entry.id} className={`${sheetStyles.row} py-2`}>
          <div className={sheetStyles.text}>
            <b className="block break-all">{entry.host}</b>
            <span className={sheetStyles.note}>
              {entry.state === "open" ? `还要歇 ${entry.remainingSeconds} 秒` : "正在试着恢复"}
              ，连着失败了 {entry.failures} 次
              {entry.lastErrorReason && `，原因是 ${entry.lastErrorReason}`}
            </span>
          </div>
          <Word
            aria-label={`恢复 ${entry.host}`}
            onClick={() => {
              resetCircuitEntry(entry.id);
              refresh(`已恢复 ${entry.host}`);
            }}
          >
            恢复
          </Word>
        </div>
      ))}
    </section>
  );
}
