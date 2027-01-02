"use client";

import { useState, useCallback, useEffect } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import { openStorage } from "@/store/actions/storageActions";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { checkLxScripts } from "@/hooks/useLxScriptChecks";
import { SourceList } from "./SourceList";
import { BackupTab } from "./tabs/BackupTab";

const TABS = [
  ["matrix", "音源"],
  ["backup", "方案和备份"],
] as const;

export function SourceManagementModal() {
  const lxScripts = useSourceConfigStore((state) => state.lxScripts);
  const isManagementModalOpen = useSourceConfigStore((state) => state.isManagementModalOpen);
  const activeManagementTab = useSourceConfigStore((state) => state.activeManagementTab);
  const updateAllHealth = useSourceConfigStore((state) => state.updateAllHealth);
  const syncBuiltinDesktopSources = useSourceConfigStore(
    (state) => state.syncBuiltinDesktopSources
  );
  const closeManagementModal = useSourceConfigStore((state) => state.closeManagementModal);
  const setActiveManagementTab = useSourceConfigStore((state) => state.setActiveManagementTab);

  // Local states
  const [isDiagnosing, setIsDiagnosing] = useState(false);
  const [diagnoseMessage, setDiagnoseMessage] = useState<string | null>(null);

  // 自带的脚本从服务器读，没读到要说出来并能重试
  const [sourcesLoading, setSourcesLoading] = useState(false);
  const [sourcesError, setSourcesError] = useState<string | null>(null);

  const runSourceSync = useCallback(async () => {
    setSourcesLoading(true);
    setSourcesError(null);
    try {
      await syncBuiltinDesktopSources();
    } catch (e) {
      setSourcesError(e instanceof Error ? e.message : "没能读取自带的音源");
    } finally {
      setSourcesLoading(false);
    }
  }, [syncBuiltinDesktopSources]);

  useEffect(() => {
    // 挂载时拉取上游配置：runSourceSync 会在开始/结束时切换 loading，属预期的同步状态更新。
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void runSourceSync();
  }, [runSourceSync]);

  // Run full health check
  const handleRunDiagnose = useCallback(async () => {
    setIsDiagnosing(true);
    setDiagnoseMessage(null);
    try {
      const res = await fetch("/api/sources/diagnose");
      const data = await res.json();
      if (data.health) {
        const startedAt = Date.now();
        // 平台先有结果先给人看，脚本要一个个慢慢试；开着的先试，关着的也试，才知道能换谁
        updateAllHealth(data.health);
        const scripts = lxScripts.filter((script) => script.enabled);
        const others = lxScripts.filter((script) => !script.enabled);
        const results = (await checkLxScripts([...scripts, ...others])).slice(0, scripts.length);
        const working = results.filter((result) => result.success);
        const latencies = working.flatMap((result) =>
          result.platforms.filter((item) => item.ok).map((item) => item.latencyMs)
        );
        updateAllHealth({
          ...data.health,
          lx_custom: {
            status: working.length > 0 ? "normal" : scripts.length > 0 ? "error" : "untested",
            latencyMs: latencies.length > 0 ? Math.min(...latencies) : 0,
            lastChecked: startedAt,
            message:
              scripts.length > 0
                ? `开着 ${scripts.length} 个脚本，${working.length} 个能用`
                : "没有开着的脚本",
          },
        });
        setDiagnoseMessage("试完了，下面是刚才的结果");
      } else {
        setDiagnoseMessage("这次没试出来，再试一次");
      }
    } catch {
      setDiagnoseMessage("没连上，检查一下网络再试");
    } finally {
      setIsDiagnosing(false);
    }
  }, [updateAllHealth, lxScripts]);

  const isBackup = activeManagementTab === "backup";

  return (
    <SideSheet
      isOpen={isManagementModalOpen}
      onClose={closeManagementModal}
      title="音源管理"
      width={760}
      // 听过的歌存在曲库的「存储」里，这里只留一个门
      actions={<Word onClick={() => openStorage("autosaved")}>听过自动存下的歌</Word>}
    >
      <div className="mt-4 shrink-0">
        <TextTabs
          label="音源管理"
          value={isBackup ? "backup" : "matrix"}
          options={TABS}
          onChange={setActiveManagementTab}
        />
      </div>
      <div className={`${sheetStyles.body} custom-scrollbar pb-6`}>
        {isBackup ? (
          <BackupTab />
        ) : (
          <SourceList
            isTesting={isDiagnosing}
            message={diagnoseMessage}
            onTest={() => void handleRunDiagnose()}
            isLoading={sourcesLoading}
            error={sourcesError}
            onRetry={() => void runSourceSync()}
            atScripts={activeManagementTab === "lx_scripts"}
          />
        )}
      </div>
    </SideSheet>
  );
}
