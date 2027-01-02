import React from "react";
import { sheetStyles } from "@/components/paper/SideSheet";

export function ControlGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className={sheetStyles.group}>{title}</h3>
      {children}
    </section>
  );
}

interface SwatchesProps {
  colors: readonly string[];
  value: string;
  onChange: (color: string) => void;
}

/** 一排颜色，最后一格可以自己调 */
export function Swatches({ colors, value, onChange }: SwatchesProps) {
  return (
    <div role="group" aria-label="颜色" className="flex flex-wrap gap-3 py-2">
      {colors.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={`颜色 ${color}`}
          aria-pressed={value === color}
          onClick={() => onChange(color)}
          className={`h-9 w-9 border border-line outline-offset-2 ${
            value === color ? "outline outline-[3px] outline-ink" : ""
          }`}
          style={{ backgroundColor: color }}
        />
      ))}
      <ColorInput label="自己调颜色" value={value} onChange={onChange} />
    </div>
  );
}

interface ColorInputProps {
  label: string;
  value: string;
  onChange: (color: string) => void;
}

/** 系统取色框只认 #rrggbb，别的写法先当白色显示 */
export function ColorInput({ label, value, onChange }: ColorInputProps) {
  return (
    <input
      type="color"
      aria-label={label}
      title={label}
      value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#ffffff"}
      onChange={(event) => onChange(event.target.value)}
      className="h-9 w-16 cursor-pointer border-2 border-ink bg-transparent p-0"
    />
  );
}
