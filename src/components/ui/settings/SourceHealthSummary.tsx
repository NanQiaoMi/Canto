import React from "react";
import { Activity } from "lucide-react";
import { DrawnRing } from "@/components/paper/Waiting";
import { StatusDot, StatusKind } from "./StatusDot";

export interface HealthRow {
  id: string;
  name: string;
  status: StatusKind;
  latencyMs: number | null;
}

export interface SourceHealthSummaryProps {
  sources: HealthRow[];
  /** 测速进行中。命名与各 Tab 的 isDiagnosing 对齐，避免同一状态两种叫法。 */
  isDiagnosing?: boolean;
  onRunDiagnose: () => void;
}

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
          {probed === 0 && !isDiagnosing && <span className="text-fg-tertiary">尚未测速</span>}
          {isDiagnosing && (
            <span className="late inline-flex items-center gap-1.5 text-fg-secondary">
              <DrawnRing size={14} />
              测速中
            </span>
          )}
          {ok > 0 && <span className="text-success">{ok} 在线</span>}
          {warn > 0 && <span className="text-warning">{warn} 需处理</span>}
          {err > 0 && <span className="text-danger">{err} 异常</span>}
          {idle > 0 && <span className="text-fg-tertiary">{idle} 未测</span>}
        </div>

        <button
          type="button"
          onClick={onRunDiagnose}
          disabled={isDiagnosing}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-control border border-line-strong text-body font-bold text-fg transition-colors hover:bg-fg/[0.06] disabled:opacity-50"
        >
          <Activity className="w-3.5 h-3.5" />
          {isDiagnosing ? "测速中…" : "快速测速"}
        </button>
      </div>

      {probed > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5">
          {sources.map((s) => (
            <span
              key={s.id}
              className="inline-flex items-center gap-1.5 text-body text-fg-secondary"
            >
              <span className="truncate max-w-[120px]">{s.name}</span>
              <StatusDot status={s.status} latencyMs={s.latencyMs ?? undefined} showLabel />
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
