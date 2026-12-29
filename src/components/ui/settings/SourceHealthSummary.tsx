import React from "react";
import { Activity } from "lucide-react";
import { DrawnRing } from "@/components/paper/Waiting";
import type { StatusKind } from "./StatusDot";

export interface HealthRow {
  id: string;
  status: StatusKind;
}

export interface SourceHealthSummaryProps {
  sources: HealthRow[];
  /** 测速进行中。命名与各 Tab 的 isDiagnosing 对齐，避免同一状态两种叫法。 */
  isDiagnosing?: boolean;
  onRunDiagnose: () => void;
}

/** 一行总数加「测一遍」。每个平台自己的状态写在下面各自那行，这里不再列一遍 */
export function SourceHealthSummary({
  sources,
  isDiagnosing = false,
  onRunDiagnose,
}: SourceHealthSummaryProps) {
  const count = (s: StatusKind) => sources.filter((x) => x.status === s).length;
  const ok = count("ok");
  const warn = count("warn");
  const err = count("error");
  const idle = count("idle");
  const probed = ok + warn + err;

  return (
    <div className="border-y border-line py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-subhead">
          <span className="font-bold text-fg">能不能连上</span>
          {probed === 0 && !isDiagnosing && <span className="text-fg-tertiary">还没测过</span>}
          {isDiagnosing && (
            <span className="late inline-flex items-center gap-1.5 text-fg-secondary">
              <DrawnRing size={14} />
              正在测
            </span>
          )}
          {ok > 0 && <span className="text-success">{ok} 个连得上</span>}
          {warn > 0 && <span className="text-warning">{warn} 个不稳</span>}
          {err > 0 && <span className="text-danger">{err} 个连不上</span>}
          {idle > 0 && <span className="text-fg-tertiary">{idle} 个没测</span>}
        </div>

        <button
          type="button"
          onClick={onRunDiagnose}
          disabled={isDiagnosing}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-control border border-line-strong text-body font-bold text-fg transition-colors hover:bg-fg/[0.06] disabled:opacity-50"
        >
          <Activity className="w-3.5 h-3.5" />
          {isDiagnosing ? "正在测" : "测一遍"}
        </button>
      </div>
    </div>
  );
}
