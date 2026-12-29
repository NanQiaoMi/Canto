"use client";

import React from "react";
import { AutoBackupRows } from "@/components/library/AutoBackupRows";
import { AskFirst } from "@/components/paper/AskFirst";
import { Word } from "@/components/paper/SideSheet";
import { resetSaved } from "@/lib/storage/resetSaved";
import { usePanelStore } from "@/store/panelStore";
import { DuplicateSongs } from "./DuplicateSongs";
import { SettingLine } from "./SettingLine";
import { SongCheckSection } from "./SongCheckSection";
import { SongGaps } from "./SongGaps";
import styles from "./Storage.module.css";
import { StorageSection } from "./StorageSection";

/** 整理：重复的、缺东西的、放不了的，和几行设置 */
export function HealthStorageTab() {
  const openPanel = usePanelStore((state) => state.openPanel);
  return (
    <div>
      <StorageSection place="tidy">
        <DuplicateSongs />
      </StorageSection>
      <SongGaps />
      <SongCheckSection />
      <section className={styles.block}>
        <h2 className={styles.head}>设置</h2>
        <AutoBackupRows />
        <SettingLine title="备份和恢复" note="现在做一份、下载到别处，或者从备份恢复">
          <Word onClick={() => openPanel("backupRestore")}>打开</Word>
        </SettingLine>
        <SettingLine title="从头开始" note="页面不对劲、别的办法都没用时再用">
          <AskFirst
            label="清空设置和记录"
            question="歌单、喜欢的歌、听歌记录、所有设置、平台登录和 AI 密钥都会没有，不能撤销。导入的歌、下载的歌和备份留着。要是还没备份，先备份一份。"
            yes="清空，重新打开"
            onYes={resetSaved}
          />
        </SettingLine>
      </section>
    </div>
  );
}
