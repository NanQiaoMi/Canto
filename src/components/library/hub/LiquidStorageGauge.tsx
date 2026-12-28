import React from "react";
import { formatStorageBytes } from "@/store/useStorageAnalyticsStore";

interface LiquidStorageGaugeProps {
  usedBytes: number;
  quotaBytes: number;
  usagePercent: number;
  className?: string;
}

/** 存储占用：一个方格，用掉多少就从底下填上多少专色 */
export const LiquidStorageGauge: React.FC<LiquidStorageGaugeProps> = ({
  usedBytes,
  quotaBytes,
  usagePercent,
  className = "",
}) => (
  <div className={`w-44 ${className}`}>
    <p className="mb-2 text-display font-bold tabular-nums text-fg">
      {usagePercent < 0.1 ? "< 0.1" : usagePercent.toFixed(1)}%
    </p>
    <div className="relative h-28 border-2 border-ink">
      <div
        className="absolute inset-x-0 bottom-0 bg-spot"
        style={{ height: `${Math.max(2, Math.min(100, usagePercent))}%` }}
      />
    </div>
    <p className="mt-2 text-caption tabular-nums text-fg-secondary">
      {formatStorageBytes(usedBytes)} / {formatStorageBytes(quotaBytes)}
    </p>
  </div>
);
