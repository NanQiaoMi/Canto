import React from "react";

export interface StatItem {
  label: string;
  value: number;
  /** 读屏和鼠标停留时念的整句 */
  title?: string;
}

const Nothing = () => <p className="py-2 text-soft">还没有记录</p>;

/** 横条：名字、长短、数 */
export function StatBars({ items }: { items: StatItem[] }) {
  const max = Math.max(...items.map((item) => item.value), 1);
  if (items.length === 0) return <Nothing />;
  return (
    <ul className="shrink-0">
      {items.map((item) => (
        <li
          key={item.label}
          className="grid min-h-[38px] grid-cols-[112px_1fr_48px] items-center gap-4"
        >
          <span className="truncate" title={item.label}>
            {item.label}
          </span>
          <span aria-hidden="true" className="h-3 bg-ink/15">
            <span
              className="block h-full bg-spot"
              style={{ width: `${(item.value / max) * 100}%` }}
            />
          </span>
          <span className="text-right tabular-nums">{item.value}</span>
        </li>
      ))}
    </ul>
  );
}

/** 竖条：一天一根。天数多时只标头尾 */
export function StatColumns({ items }: { items: StatItem[] }) {
  const max = Math.max(...items.map((item) => item.value), 1);
  const isDense = items.length > 10;
  if (items.length === 0) return <Nothing />;
  return (
    <ul className={`flex h-36 shrink-0 items-end ${isDense ? "gap-1" : "gap-3"}`}>
      {items.map((item, index) => (
        <li
          key={item.label}
          title={item.title}
          className="flex h-full min-w-0 flex-1 flex-col justify-end"
        >
          <span className="sr-only">{item.title}</span>
          {!isDense && (
            <span aria-hidden="true" className="pb-1 text-center text-body tabular-nums">
              {item.value || ""}
            </span>
          )}
          <span
            aria-hidden="true"
            className={item.value ? "bg-spot" : "bg-ink/20"}
            style={{ height: item.value ? `${Math.max(4, (item.value / max) * 70)}%` : 2 }}
          />
          <span
            aria-hidden="true"
            className="h-6 whitespace-nowrap pt-1 text-body tabular-nums text-soft"
          >
            {!isDense || index === 0
              ? item.label
              : index === items.length - 1 && <span className="float-right">{item.label}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** 一天 24 小时刻成一圈，放得越多刻得越长 */
export function ListeningClock({ hourly }: { hourly: Record<number, number> }) {
  const counts = Array.from({ length: 24 }, (_, hour) => Number(hourly[hour]) || 0);
  const max = Math.max(...counts);
  if (max === 0) return <Nothing />;
  const at = (hour: number, radius: number) => {
    const angle = (hour / 24) * Math.PI * 2 - Math.PI / 2;
    return [130 + radius * Math.cos(angle), 130 + radius * Math.sin(angle)];
  };
  return (
    <svg
      viewBox="0 0 260 260"
      role="img"
      aria-label={counts
        .map((count, hour) => (count ? `${hour} 点 ${count} 次` : ""))
        .filter(Boolean)
        .join("，")}
      className="mx-auto w-full max-w-[320px] shrink-0"
    >
      <circle cx={130} cy={130} r={42} className="fill-none stroke-ink/30" strokeWidth={1} />
      {counts.map((count, hour) => {
        const [x1, y1] = at(hour, 46);
        const [x2, y2] = at(hour, 46 + (count ? 8 + (count / max) * 52 : 3));
        return (
          <line
            key={hour}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            strokeWidth={count ? 7 : 2}
            className={count ? "stroke-spot" : "stroke-ink/30"}
          >
            <title>{`${hour} 点，${count} 次`}</title>
          </line>
        );
      })}
      {[0, 6, 12, 18].map((hour) => {
        const [x, y] = at(hour, 119);
        return (
          <text
            key={hour}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={13}
            className="fill-ink"
          >
            {hour}
          </text>
        );
      })}
    </svg>
  );
}
