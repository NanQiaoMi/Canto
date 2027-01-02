import React, { useId } from "react";
import { sheetStyles } from "@/components/paper/SideSheet";

interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  /** 名字右边的几个词 */
  words?: React.ReactNode;
  note?: React.ReactNode;
}

/** 名字在上、一条横线在下的输入框 */
export function Field({ label, words, note, ...input }: FieldProps) {
  const id = useId();
  return (
    <div className="pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
        <label htmlFor={id} className="font-bold">
          {label}
        </label>
        {words && <div className={sheetStyles.acts}>{words}</div>}
      </div>
      <input id={id} type="text" spellCheck={false} {...input} className={sheetStyles.field} />
      {note && <p className="mt-1 text-body text-soft">{note}</p>}
    </div>
  );
}
