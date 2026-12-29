import React from "react";
import styles from "./Storage.module.css";

interface SettingLineProps {
  title: string;
  note?: React.ReactNode;
  children?: React.ReactNode;
}

/** 一行设置：左边是什么，右边选几个字 */
export function SettingLine({ title, note, children }: SettingLineProps) {
  return (
    <div className={styles.setting}>
      <div>
        <b>{title}</b>
        {note && <p>{note}</p>}
      </div>
      {children && <div className={styles.choice}>{children}</div>}
    </div>
  );
}
