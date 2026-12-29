import React from "react";

interface TextTabsProps<T extends string> {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}

/** 曲库里的二级切换：只有文字，选中的加粗并画专色下划线 */
export function TextTabs<T extends string>({ label, value, options, onChange }: TextTabsProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap gap-x-5 gap-y-1 [@media(pointer:coarse)]:gap-y-3"
    >
      {options.map(([id, text]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`word-line pb-[7px] pt-1 text-subhead transition-colors [--line-at:0px] [--line-color:rgb(var(--c-spot))] ${
            value === id ? "font-bold text-ink" : "text-soft hover:text-ink"
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
