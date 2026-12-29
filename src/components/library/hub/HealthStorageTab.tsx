"use client";

import React, { useState } from "react";
import { AutoBackupRows } from "@/components/library/AutoBackupRows";
import { AskFirst } from "@/components/paper/AskFirst";
import { Word } from "@/components/paper/SideSheet";
import { useNetworkAudioCache } from "@/hooks/useNetworkAudioCache";
import { resetSaved } from "@/lib/storage/resetSaved";
import { CACHE_LIMITS_GB, readCacheLimitGb, setCacheLimitGb } from "@/services/networkAudioCache";
import { showToast } from "@/store/actions/uiActions";
import { usePanelStore } from "@/store/panelStore";
import { formatStorageBytes, useStorageAnalyticsStore } from "@/store/useStorageAnalyticsStore";
import { DuplicateSongs } from "./DuplicateSongs";
import { SettingLine } from "./SettingLine";
import { SongCheckSection } from "./SongCheckSection";
import styles from "./Storage.module.css";
import { TextTabs } from "./TextTabs";

const LIMITS = CACHE_LIMITS_GB.map((limit) => [String(limit), `${limit} GB`] as const);

function CacheRow() {
  const bytes = useStorageAnalyticsStore((state) => state.storageDetails.cacheBytes);
  const count = useStorageAnalyticsStore((state) => state.storageDetails.cacheCount);
  const refresh = useStorageAnalyticsStore((state) => state.refreshAnalytics);
  const { clearAllCache } = useNetworkAudioCache();
  const [limit, setLimit] = useState(readCacheLimitGb);

  const change = async (next: number) => {
    setLimit(next);
    try {
      const removed = await setCacheLimitGb(next);
      if (removed > 0) showToast(`清掉了最久没听的 ${removed} 首`);
    } catch {
      setLimit(readCacheLimitGb());
      showToast("没记下来，浏览器给的空间满了", "error");
    }
    void refresh();
  };

  return (
    <SettingLine
      title="听过的歌自动存下，最多占"
      note={
        <>
          再听时不用等。
          {count > 0 ? `现在存了 ${count} 首，${formatStorageBytes(bytes)}。` : "现在还没有。"}
          满了先清最久没听的，最多 200 首。
        </>
      }
    >
      <TextTabs
        label="自动存下的歌最多占多少"
        value={String(limit)}
        options={LIMITS}
        onChange={(value) => void change(Number(value))}
      />
      {count > 0 && (
        <AskFirst
          label="现在清掉"
          question={`清掉 ${count} 首，腾出 ${formatStorageBytes(bytes)}。导入的和下载的歌不动，以后听到时会再存。`}
          yes="清掉"
          onYes={() =>
            void clearAllCache().then(async (left) => {
              await refresh();
              if (left > 0) showToast("没清干净，再试一次", "error");
              else showToast("清掉了", "success");
            })
          }
        />
      )}
    </SettingLine>
  );
}

/** 整理：重复的、放不了的，和几行设置 */
export function HealthStorageTab() {
  const openPanel = usePanelStore((state) => state.openPanel);
  return (
    <div>
      <DuplicateSongs />
      <SongCheckSection />
      <section className={styles.block}>
        <h2 className={styles.head}>设置</h2>
        <CacheRow />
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
