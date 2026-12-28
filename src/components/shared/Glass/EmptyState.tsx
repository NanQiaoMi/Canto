"use client";

import React from "react";

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  className = "",
}: EmptyStateProps) {
  return (
    <div className={`flex flex-col items-start py-6 ${className}`}>
      {icon && <div className="mb-4 text-fg-tertiary">{icon}</div>}
      <h3 className="text-title font-bold text-fg">{title}</h3>
      {description && <p className="mt-1 max-w-md text-body text-fg-secondary">{description}</p>}
      {(action || actionLabel || secondaryActionLabel) && (
        <div className="mt-5 flex flex-wrap items-center gap-4">
          {action}
          {actionLabel && (
            <button
              type="button"
              onClick={onAction}
              className="rounded-control bg-emphasis px-4 py-2 text-body font-bold text-emphasis-contrast transition-colors hover:bg-emphasis/90"
            >
              {actionLabel}
            </button>
          )}
          {secondaryActionLabel && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="rounded-control border border-line-strong px-4 py-2 text-body font-bold text-fg transition-colors hover:bg-fg/[0.06]"
            >
              {secondaryActionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
