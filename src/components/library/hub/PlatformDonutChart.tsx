"use client";

import React, { useState } from "react";
import { PlatformStats } from "@/store/useStorageAnalyticsStore";

interface PlatformDonutChartProps {
  stats: PlatformStats;
  className?: string;
}

export const PlatformDonutChart: React.FC<PlatformDonutChartProps> = ({
  stats,
  className = "",
}) => {
  const [hoveredPlatform, setHoveredPlatform] = useState<string | null>(null);

  const total = Math.max(1, stats.total);

  const segments = [
    {
      id: "netease",
      name: "网易云音乐",
      count: stats.netease,
      color: "#c8453a",
    },
    { id: "qq", name: "QQ音乐", count: stats.qq, color: "#3f8a55" },
    { id: "kugou", name: "酷狗音乐", count: stats.kugou, color: "#2f7f9c" },
    { id: "kuwo", name: "酷我音乐", count: stats.kuwo, color: "#c98a1b" },
    {
      id: "qishui",
      name: "汽水音乐",
      count: stats.qishui,
      color: "#6b62b8",
    },
    {
      id: "local",
      name: "本地音乐",
      count: stats.local,
      color: "rgb(var(--c-ink))",
    },
  ].filter((s) => s.count > 0);

  const validSegments =
    segments.length > 0
      ? segments
      : [
          {
            id: "local",
            name: "本地/导入",
            count: total,
            color: "rgb(var(--c-ink))",
          },
        ];

  // SVG circle calculation
  const size = 160;
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let currentOffset = 0;
  const renderedArcs = validSegments.map((seg) => {
    const fraction = seg.count / total;
    const strokeDasharray = `${fraction * circumference} ${circumference}`;
    const strokeDashoffset = -currentOffset;
    currentOffset += fraction * circumference;

    return {
      ...seg,
      fraction,
      percent: (fraction * 100).toFixed(1),
      strokeDasharray,
      strokeDashoffset,
    };
  });

  const activeSegment = hoveredPlatform ? renderedArcs.find((s) => s.id === hoveredPlatform) : null;

  return (
    <div className={`flex flex-col sm:flex-row items-center gap-6 ${className}`}>
      {/* SVG Donut */}
      <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
        <svg width={size} height={size} className="transform -rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke="rgb(var(--c-ink) / 0.1)"
            strokeWidth={strokeWidth}
          />
          {renderedArcs.map((arc) => (
            <circle
              key={arc.id}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke={arc.color}
              strokeWidth={hoveredPlatform === arc.id ? strokeWidth + 4 : strokeWidth}
              strokeDasharray={arc.strokeDasharray}
              strokeDashoffset={arc.strokeDashoffset}
              className="transition-all duration-300 cursor-pointer"
              onMouseEnter={() => setHoveredPlatform(arc.id)}
              onMouseLeave={() => setHoveredPlatform(null)}
            />
          ))}
        </svg>

        {/* Center Hover Label */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none text-center px-2">
          {activeSegment ? (
            <>
              <span className="text-caption font-bold text-fg truncate max-w-[90px]">
                {activeSegment.name}
              </span>
              <span className="text-body font-bold text-fg tabular-nums">
                {activeSegment.count} 首
              </span>
              <span className="text-caption text-fg-tertiary tabular-nums">
                {activeSegment.percent}%
              </span>
            </>
          ) : (
            <>
              <span className="text-lg font-bold text-fg tabular-nums">{total}</span>
              <span className="text-caption text-fg-tertiary font-semibold">全网音源</span>
            </>
          )}
        </div>
      </div>

      {/* Legend Badges */}
      <div className="flex flex-col gap-2 w-full max-w-[200px]">
        {renderedArcs.map((item) => (
          <div
            key={item.id}
            onMouseEnter={() => setHoveredPlatform(item.id)}
            onMouseLeave={() => setHoveredPlatform(null)}
            className={`flex items-center justify-between text-caption px-2.5 py-1.5 transition-all cursor-pointer ${
              hoveredPlatform === item.id
                ? "bg-ink/[0.07] ring-1 ring-ink/40"
                : "bg-surface-content hover:bg-ink/[0.06]"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span className="text-fg font-medium truncate text-caption">{item.name}</span>
            </div>
            <div className="flex items-center gap-1.5 tabular-nums text-caption shrink-0">
              <span className="font-bold text-fg">{item.count}</span>
              <span className="text-fg-tertiary">({item.percent}%)</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
