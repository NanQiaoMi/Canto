"use client";

import React from "react";

interface LoadingSkeletonProps {
  className?: string;
  count?: number;
  variant?: "card" | "line" | "circle" | "text-block";
}

export function LoadingSkeleton({
  className = "",
  count = 1,
  variant = "line",
}: LoadingSkeletonProps) {
  const items = Array.from({ length: count }, (_, i) => i);

  const variantStyles = {
    card: "h-20 rounded-card",
    line: "h-4 rounded-control",
    circle: "h-10 w-10 rounded-full",
    "text-block": "h-20 rounded-card",
  };

  return (
    <div className={`space-y-3 ${className}`} role="status" aria-label="加载中">
      {items.map((i) => (
        <div
          key={i}
          className={`animate-pulse bg-fg/[0.08] motion-reduce:animate-none ${variantStyles[variant]}`}
        />
      ))}
    </div>
  );
}
