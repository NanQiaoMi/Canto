"use client";

import React from "react";
import { setAutoBackup } from "@/store/actions/backupActions";
import { useBackupRestoreStore } from "@/store/backupRestoreStore";
import { TextTabs } from "./hub/TextTabs";
import { SettingLine } from "./hub/SettingLine";

const HOW_OFTEN = [
  ["off", "不自动"],
  ["daily", "每天"],
  ["weekly", "每周"],
  ["monthly", "每月"],
] as const;
const KEEP = [
  ["3", "3 份"],
  ["5", "5 份"],
  ["10", "10 份"],
] as const;

/** 自动备份的两行设置。「存储」和「备份恢复」里是同一份 */
export function AutoBackupRows() {
  const plan = useBackupRestoreStore((state) => state.schedules.find(({ enabled }) => enabled));
  const keep = plan?.maxBackups ?? 10;
  return (
    <>
      <SettingLine
        title="自动备份"
        note={
          plan?.lastBackup
            ? `上一次是 ${new Date(plan.lastBackup).toLocaleDateString("zh-CN")}`
            : "设置、歌单、喜欢的歌和听歌记录，不含音乐文件和账号"
        }
      >
        <TextTabs
          label="多久自动备份一次"
          value={plan?.frequency ?? "off"}
          options={HOW_OFTEN}
          onChange={(value) => setAutoBackup(value === "off" ? null : value, keep)}
        />
      </SettingLine>
      {plan && (
        <SettingLine title="留最近几份" note="只清自动做的，自己动手备份的不动">
          <TextTabs
            label="留最近几份自动备份"
            value={String(keep) as "3" | "5" | "10"}
            options={KEEP}
            onChange={(value) => setAutoBackup(plan.frequency, Number(value))}
          />
        </SettingLine>
      )}
    </>
  );
}
