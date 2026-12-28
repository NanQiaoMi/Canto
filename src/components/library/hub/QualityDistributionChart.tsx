"use client";

import React from "react";
import { QualityStats } from "@/store/useStorageAnalyticsStore";

interface QualityDistributionChartProps {
  stats: QualityStats;
  selectedQuality?: string | null;
  onSelectQuality?: (quality: string | null) => void;
  className?: string;
}

export const QualityDistributionChart: React.FC<QualityDistributionChartProps> = ({
  stats,
  selectedQuality,
  onSelectQuality,
  className = "",
}) => {
  const total = stats.total || 1;

  const items = [
    {
      id: "hires",
      label: "Hi-Res 母带",
      sub: "96kHz / 24bit",
      count: stats.hiresCount,
      percent: ((stats.hiresCount / total) * 100).toFixed(1),
    },
    {
      id: "lossless",
      label: "无损 FLAC",
      sub: "44.1kHz / 16bit",
      count: stats.flacCount,
      percent: ((stats.flacCount / total) * 100).toFixed(1),
    },
    {
      id: "320k",
      label: "极高品质",
      sub: "320 kbps MP3",
      count: stats.high320kCount,
      percent: ((stats.high320kCount / total) * 100).toFixed(1),
    },
    {
      id: "128k",
      label: "标准码率",
      sub: "128 kbps",
      count: stats.standard128kCount,
      percent: ((stats.standard128kCount / total) * 100).toFixed(1),
    },
  ];

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      {items.map((item) => {
        const isSelected = selectedQuality === item.id;
        const widthPct = Math.max(1, Math.min(100, (item.count / total) * 100));

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              if (onSelectQuality) {
                onSelectQuality(isSelected ? null : item.id);
              }
            }}
            aria-pressed={isSelected}
            className={`w-full px-2 py-2 text-left ${isSelected ? "bg-ink/[0.07]" : "hover:bg-ink/[0.06]"}`}
          >
            <span className="flex items-baseline justify-between gap-3 text-body">
              <span className="min-w-0 truncate">
                <b className="font-bold text-fg">{item.label}</b>
                <span className="ml-2 text-caption text-fg-tertiary">{item.sub}</span>
              </span>
              <span className="shrink-0 tabular-nums text-fg">
                {item.count} 首
                <span className="ml-2 inline-block w-12 text-right text-fg-tertiary">
                  {item.percent}%
                </span>
              </span>
            </span>
            <span className="mt-1.5 block h-2 bg-ink/[0.12]">
              {item.count > 0 && (
                <span className="block h-full bg-spot" style={{ width: `${widthPct}%` }} />
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
};
