import React from "react";

export interface SettingSectionProps {
  /** 分组标题，小字号 + 大字距，对应 Apple 系统设置的组头 */
  title?: string;
  description?: string;
  /** 组头右侧动作（如「全部测速」） */
  action?: React.ReactNode;
  children: React.ReactNode;
}

export function SettingSection({ title, description, action, children }: SettingSectionProps) {
  const hasHeader = Boolean(title || description || action);
  return (
    <section className="mb-7 last:mb-0">
      {hasHeader && (
        <div className="flex items-end justify-between gap-3 px-1 mb-2">
          <div className="min-w-0">
            {title && <h3 className="text-subhead font-bold text-fg">{title}</h3>}
            {description && (
              <p className="mt-1 text-[12px] leading-relaxed text-fg-tertiary">{description}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className="rounded-card bg-surface-content border border-line overflow-hidden">
        {children}
      </div>
    </section>
  );
}
