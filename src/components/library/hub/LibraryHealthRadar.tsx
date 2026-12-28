"use client";

import React from "react";
import { HealthRadarMetrics, DiagnosticItem } from "@/store/useStorageAnalyticsStore";
import { Activity, ShieldCheck, AlertTriangle, Sparkles } from "lucide-react";

interface LibraryHealthRadarProps {
  metrics: HealthRadarMetrics;
  diagnostics: DiagnosticItem[];
  onActionClick?: (actionKey: string) => void;
  className?: string;
}

export const LibraryHealthRadar: React.FC<LibraryHealthRadarProps> = ({
  metrics,
  diagnostics,
  onActionClick,
  className = "",
}) => {
  // 6 dimensions: 无损率、封面率、歌词率、有效源、去重度、离线率
  const dimensions = [
    { label: "无损覆盖", value: metrics.losslessRate },
    { label: "封面完整", value: metrics.coverCoverage },
    { label: "歌词匹配", value: metrics.lyricsCoverage },
    { label: "音源可用", value: metrics.activeSourceRate },
    { label: "去重健康", value: metrics.dedupHealth },
    { label: "离线就绪", value: metrics.offlineRate },
  ];

  const size = 200;
  const center = size / 2;
  const maxRadius = 75;
  const sides = dimensions.length;
  const angleStep = (Math.PI * 2) / sides;

  // Compute radar polygon points
  const points = dimensions
    .map((dim, i) => {
      const angle = i * angleStep - Math.PI / 2;
      const r = (Math.max(10, Math.min(100, dim.value)) / 100) * maxRadius;
      const x = center + r * Math.cos(angle);
      const y = center + r * Math.sin(angle);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  // Grid level webs
  const levels = [0.33, 0.66, 1.0];

  const getScoreColor = (score: number) => {
    if (score >= 90) return "text-success border-success/40 bg-success/10";
    if (score >= 75) return "text-fg border-line bg-ink/[0.07]";
    if (score >= 60) return "text-warning border-warning/40 bg-warning/10";
    return "text-danger border-danger/40 bg-danger/10";
  };

  return (
    <div className={`flex flex-col xl:flex-row items-center gap-6 ${className}`}>
      {/* Radar Graphic */}
      <div className="relative w-52 h-52 shrink-0 flex items-center justify-center">
        <svg width={size} height={size} className="overflow-visible">
          {/* Background web rings */}
          {levels.map((lvl, lIdx) => {
            const levelPoints = dimensions
              .map((_, i) => {
                const angle = i * angleStep - Math.PI / 2;
                const r = lvl * maxRadius;
                const x = center + r * Math.cos(angle);
                const y = center + r * Math.sin(angle);
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              })
              .join(" ");

            return (
              <polygon
                key={lIdx}
                points={levelPoints}
                fill="none"
                stroke="rgb(var(--c-ink) / 0.18)"
                strokeWidth="1"
              />
            );
          })}

          {/* Axis lines */}
          {dimensions.map((_, i) => {
            const angle = i * angleStep - Math.PI / 2;
            const x = center + maxRadius * Math.cos(angle);
            const y = center + maxRadius * Math.sin(angle);
            return (
              <line
                key={i}
                x1={center}
                y1={center}
                x2={x}
                y2={y}
                stroke="rgb(var(--c-ink) / 0.18)"
                strokeWidth="1"
              />
            );
          })}

          {/* Data Filled Polygon */}
          <polygon
            points={points}
            fill="rgb(var(--c-spot) / 0.22)"
            stroke="rgb(var(--c-spot))"
            strokeWidth="1.5"
          />

          {/* Point Dots */}
          {dimensions.map((dim, i) => {
            const angle = i * angleStep - Math.PI / 2;
            const r = (Math.max(10, Math.min(100, dim.value)) / 100) * maxRadius;
            const x = center + r * Math.cos(angle);
            const y = center + r * Math.sin(angle);

            return (
              <circle
                key={i}
                cx={x}
                cy={y}
                r="3"
                fill="rgb(var(--c-spot))"
                stroke="rgb(var(--c-sheet))"
                strokeWidth="1.5"
              />
            );
          })}
        </svg>

        {/* Center Score Badge */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none">
          <span className="text-xl font-bold text-fg tabular-nums">{metrics.overallScore}</span>
          <span className="text-caption font-bold text-fg-tertiary">体检总分</span>
        </div>
      </div>

      {/* Diagnostics List & Optimization Cards */}
      <div className="flex flex-col gap-2.5 w-full flex-1 min-w-0">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-fg" />
            <h4 className="text-caption font-bold text-fg tracking-tight">曲库健康诊断与优化</h4>
          </div>
          <span
            className={`text-caption font-bold px-2 py-0.5 border ${getScoreColor(metrics.overallScore)} tabular-nums`}
          >
            {metrics.overallScore >= 90
              ? "状态极佳"
              : metrics.overallScore >= 75
                ? "运行良好"
                : "建议体检"}
          </span>
        </div>

        {diagnostics.length > 0 ? (
          diagnostics.map((item) => (
            <div
              key={item.id}
              className={`flex items-start justify-between p-2.5 border transition-all ${
                item.type === "danger"
                  ? "bg-danger/10 border-danger/40"
                  : item.type === "warning"
                    ? "bg-warning/10 border-warning/40"
                    : "bg-surface-content border-line hover:border-line"
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0 pr-2">
                {item.type === "danger" || item.type === "warning" ? (
                  <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
                ) : (
                  <Sparkles className="w-4 h-4 text-fg shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className="text-caption font-semibold text-fg tracking-tight leading-tight">
                    {item.title}
                  </p>
                  <p className="text-caption text-fg-tertiary leading-normal mt-0.5 line-clamp-2">
                    {item.message}
                  </p>
                </div>
              </div>

              {item.actionText && item.actionKey ? (
                <button
                  type="button"
                  onClick={() => onActionClick?.(item.actionKey!)}
                  className="px-3 py-1 bg-ink/[0.07] hover:bg-ink/[0.06] text-fg font-medium text-caption border border-line transition-all shrink-0 whitespace-nowrap cursor-pointer"
                >
                  {item.actionText}
                </button>
              ) : null}
            </div>
          ))
        ) : (
          <div className="flex items-center gap-2 p-3 bg-surface-content border border-line text-fg text-caption">
            <ShieldCheck className="w-4 h-4 text-success shrink-0" />
            <span>全量曲库指标健康，无损坏或冗余文件。</span>
          </div>
        )}
      </div>
    </div>
  );
};
