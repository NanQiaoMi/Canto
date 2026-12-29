import React from "react";
import { PaperIcon } from "./icons";
import styles from "./HeartMark.module.css";

/**
 * 「喜欢」的心：点了以后颜色从下往上灌满一次。
 * 换歌时要给它换 key，否则别的歌的状态也会灌一遍。
 */
export function HeartMark({ isOn, size = 22 }: { isOn: boolean; size?: number }) {
  return (
    <span className={styles.heart} data-on={isOn || undefined} aria-hidden="true">
      <span className={styles.rest}>
        <PaperIcon name="heart" size={size} />
      </span>
      <span className={styles.fill}>
        <span>
          <PaperIcon name="heart" size={size} />
        </span>
      </span>
    </span>
  );
}
