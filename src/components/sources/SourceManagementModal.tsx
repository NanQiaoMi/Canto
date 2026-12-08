"use client";

import { useState, useCallback, useMemo, useEffect } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { X, Sliders, Code2, Activity, Download, HardDrive } from "lucide-react";
import { Surface, Button } from "@/components/ui/base";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { SourceMatrixTab } from "./tabs/SourceMatrixTab";
import { LxScriptsTab } from "./tabs/LxScriptsTab";
import { DiagnosticsTab } from "./tabs/DiagnosticsTab";
import { BackupTab } from "./tabs/BackupTab";
import { OfflineCacheTab } from "./tabs/OfflineCacheTab";

export function SourceManagementModal() {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const sources = useSourceConfigStore((state) => state.sources);
  const isManagementModalOpen = useSourceConfigStore((state) => state.isManagementModalOpen);
  const activeManagementTab = useSourceConfigStore((state) => state.activeManagementTab);
  const updateAllHealth = useSourceConfigStore((state) => state.updateAllHealth);
  const syncBuiltinDesktopSources = useSourceConfigStore(
    (state) => state.syncBuiltinDesktopSources
  );
  const closeManagementModal = useSourceConfigStore((state) => state.closeManagementModal);
  const setActiveManagementTab = useSourceConfigStore((state) => state.setActiveManagementTab);
  const _setSourceCredentials = useSourceConfigStore((state) => state.setSourceCredentials);
  const _updateLXScript = useSourceConfigStore((state) => state.updateLXScript);

  // Local states
  const [isDiagnosing, setIsDiagnosing] = useState(false);
  const [diagnoseMessage, setDiagnoseMessage] = useState<string | null>(null);

  // 三态接线：把「即发即忘」的同步包成带 loading/error 的可重试任务，再传给 5 个 Tab。
  const [sourcesLoading, setSourcesLoading] = useState(false);
  const [sourcesError, setSourcesError] = useState<string | null>(null);

  const runSourceSync = useCallback(async () => {
    setSourcesLoading(true);
    setSourcesError(null);
    try {
      await syncBuiltinDesktopSources();
    } catch (e) {
      setSourcesError(e instanceof Error ? e.message : "音源配置同步失败");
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
    setDiagnoseMessage("正在向 7 大音源端点发起并发测速与连通性诊断...");
    try {
      const res = await fetch("/api/sources/diagnose");
      const data = await res.json();
      if (data.health) {
        updateAllHealth(data.health);
        setDiagnoseMessage("体检完成，所有音源连通性已更新至最新状态。");
      } else {
        setDiagnoseMessage("诊断返回异常，请重试。");
      }
    } catch {
      setDiagnoseMessage("诊断请求失败，请检查网络环境。");
    } finally {
      setIsDiagnosing(false);
    }
  }, [updateAllHealth]);

  const sourceList = useMemo(() => Object.values(sources), [sources]);

  if (!isManagementModalOpen) return null;

  return (
    <AnimatePresence>
      <div className="source-management-motion-scope fixed inset-0 z-[99999] flex items-center justify-center p-2.5 sm:p-4 lg:p-6 select-none">
        {/* Backdrop */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={shouldReduceMotion ? { duration: 0 } : undefined}
          onClick={closeManagementModal}
          className="absolute inset-0 bg-black/65 cursor-pointer"
        />

        {/* Modal Window */}
        <motion.div
          initial={shouldReduceMotion ? false : { scale: 0.95, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={
            shouldReduceMotion ? { scale: 1, opacity: 0, y: 0 } : { scale: 0.95, opacity: 0, y: 20 }
          }
          transition={
            shouldReduceMotion ? { duration: 0 } : { type: "spring", stiffness: 350, damping: 30 }
          }
          className="relative w-full max-w-4xl max-h-[90dvh] min-h-0 flex flex-col"
        >
          <Surface
            level="float"
            className="w-full max-h-[90dvh] min-h-0 overflow-hidden flex flex-col text-fg"
          >
            {/* Header */}
            <div className="flex items-start sm:items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-line bg-gradient-to-b from-white/[0.04] to-transparent backdrop-blur-glass shrink-0">
              <div className="min-w-0">
                <h2 className="text-subhead sm:text-title font-semibold text-fg tracking-tight">
                  全网多音源矩阵与扩展中心
                </h2>
                <p className="text-caption text-fg-tertiary mt-0.5">
                  管理 7 大官方音源、洛雪自定义 JS 脚本与并行解析策略
                </p>
              </div>

              <Button
                variant="ghost"
                size="sm"
                onClick={closeManagementModal}
                aria-label="关闭音源管理"
                title="关闭音源管理"
                icon={<X className="w-4 h-4" />}
                className="w-8 h-8 p-0 shrink-0"
              />
            </div>

            {/* Navigation Tabs */}
            <div
              role="group"
              aria-label="音源管理功能"
              className="flex items-center gap-1.5 px-4 sm:px-6 py-2.5 border-b border-line backdrop-blur-glass shrink-0 overflow-x-auto no-scrollbar scrollbar-hide select-none"
              style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
              onWheel={(e) => {
                if (e.deltaY !== 0) {
                  e.currentTarget.scrollLeft += e.deltaY;
                }
              }}
            >
              {[
                { id: "matrix", label: "音源矩阵控制台", icon: Sliders },
                { id: "lx_scripts", label: "洛雪 / 自定义脚本", icon: Code2 },
                { id: "diagnostics", label: "一键健康诊断", icon: Activity },
                { id: "offline_cache", label: "离线缓存管理", icon: Download },
                { id: "backup", label: "预设方案与备份", icon: HardDrive },
              ].map((tab) => {
                const Icon = tab.icon;
                const isSelected = activeManagementTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      setActiveManagementTab(tab.id as Parameters<typeof setActiveManagementTab>[0])
                    }
                    className={`relative px-3 py-1.5 rounded-control text-caption transition-all flex items-center gap-1.5 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                      isSelected
                        ? "bg-white/[0.10] border border-line-strong text-fg font-semibold shadow-raise"
                        : "border border-transparent text-fg-secondary font-medium hover:bg-white/[0.04] hover:text-fg"
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${isSelected ? "text-info" : "text-fg-tertiary"}`}
                    />
                    <span>{tab.label}</span>
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-2 bottom-0 h-0.5 bg-emphasis"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Modal Body */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar p-3 sm:p-6 space-y-5 sm:space-y-6">
              {activeManagementTab === "matrix" && (
                <SourceMatrixTab
                  sourceList={sourceList}
                  isDiagnosing={isDiagnosing}
                  onRunDiagnose={handleRunDiagnose}
                  loading={sourcesLoading}
                  error={sourcesError}
                  onRetry={runSourceSync}
                />
              )}

              {activeManagementTab === "lx_scripts" && (
                <LxScriptsTab
                  loading={sourcesLoading}
                  error={sourcesError}
                  onRetry={runSourceSync}
                />
              )}

              {activeManagementTab === "diagnostics" && (
                <DiagnosticsTab
                  sourceList={sourceList}
                  isDiagnosing={isDiagnosing}
                  diagnoseMessage={diagnoseMessage}
                  onRunDiagnose={handleRunDiagnose}
                  loading={sourcesLoading}
                  error={sourcesError}
                  onRetry={runSourceSync}
                />
              )}

              {activeManagementTab === "backup" && (
                <BackupTab loading={sourcesLoading} error={sourcesError} onRetry={runSourceSync} />
              )}

              {activeManagementTab === "offline_cache" && <OfflineCacheTab />}
            </div>
          </Surface>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
