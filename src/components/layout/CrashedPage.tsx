"use client";

import React from "react";
import { DeadEnd } from "./DeadEnd";
import styles from "./DeadEnd.module.css";

/** 整个界面都没画出来：能做的只有重新打开，歌和歌单存在别处，不受影响 */
export function CrashedPage({ message, hint }: { message?: string; hint: string }) {
  return (
    <DeadEnd title="这里出错了" hint={hint}>
      <button type="button" className={styles.main} onClick={() => window.location.reload()}>
        重新打开
      </button>
      <details className={styles.more}>
        <summary>查看错误详情</summary>
        <pre>{message || "没有更多信息"}</pre>
      </details>
    </DeadEnd>
  );
}
