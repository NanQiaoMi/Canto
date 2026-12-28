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
    <div role="group" aria-label={label} className="flex flex-wrap gap-x-5 gap-y-1">
      {options.map(([id, text]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`border-b-[3px] py-1 text-subhead transition-colors ${
            value === id
              ? "border-spot font-bold text-ink"
              : "border-transparent text-soft hover:text-ink"
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
