"use client";

import { useState } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { sheetStyles } from "@/components/paper/SideSheet";
import { useSourceConfigStore, isSourceUsable } from "@/store/sourceConfigStore";
import { usePanelStore } from "@/store/panelStore";
import { useUserAccountStore, isPlatformLoggedIn, PlatformType } from "@/store/userAccountStore";
import { QualityTier, SingleSourceConfig } from "@/types/sourceConfig";
import type { MusicSourceId } from "@/types/sourceConfig";
import {
  ErrorBanner,
  SettingSection,
  SettingRow,
  SourceHealthSummary,
  type HealthRow,
  type StatusKind,
} from "@/components/ui/settings";
import { EmptyState } from "@/components/shared/Glass/EmptyState";
import { LoadingSkeleton } from "@/components/shared/Glass/LoadingSkeleton";
import { Button } from "@/components/ui/base";

const QUALITY_OPTIONS: { value: QualityTier; label: string; tag: string }[] = [
  { value: "auto", label: "有多好听多好", tag: "AUTO" },
  { value: "hires", label: "高清（Hi-Res、DSD）", tag: "HI-RES" },
  { value: "flac", label: "无损（FLAC）", tag: "FLAC" },
  { value: "320k", label: "较高（320k）", tag: "320K" },
  { value: "128k", label: "省流量（128k）", tag: "128K" },
];

const RESOLUTION_MODES = [
  ["hybrid_racing", "所有音源一起找，谁快用谁"],
  ["lx_only", "只用洛雪脚本"],
] as const;

/** 需要登录后才能解码的平台 */
const OFFICIAL_IDS: MusicSourceId[] = ["netease", "qq", "kugou", "kuwo", "qishui"];
/** 本地母带与洛雪自定义脚本，无需平台登录 */
const EXTENDED_IDS: MusicSourceId[] = ["local", "lx_custom"];

interface SourceMatrixTabProps {
  sourceList: SingleSourceConfig[];
  isDiagnosing: boolean;
  onRunDiagnose: () => void;
  /** 上游配置拉取中。缺省（undefined）时保持原有渲染，由外壳 Task 10 接线。 */
  loading?: boolean;
  /** 拉取失败文案。缺省时不渲染错误态。 */
  error?: string | null;
  /** 错误态「重试」回调。缺省时按钮仍渲染但为空操作。 */
  onRetry?: () => void;
}

export function SourceMatrixTab({
  sourceList,
  isDiagnosing,
  onRunDiagnose,
  loading,
  error,
  onRetry,
}: SourceMatrixTabProps) {
  const resolutionMode = useSourceConfigStore((state) => state.resolutionMode);
  const setResolutionMode = useSourceConfigStore((state) => state.setResolutionMode);
  const toggleSource = useSourceConfigStore((state) => state.toggleSource);
  const setSourceQuality = useSourceConfigStore((state) => state.setSourceQuality);
  const setSourcePriority = useSourceConfigStore((state) => state.setSourcePriority);
  const setSourceConfig = useSourceConfigStore((state) => state.setSourceConfig);
  const resetToDefaults = useSourceConfigStore((state) => state.resetToDefaults);
  const setActivePlatform = useUserAccountStore((state) => state.setActivePlatform);
  const closeManagementModal = useSourceConfigStore((state) => state.closeManagementModal);
  const openPanel = usePanelStore((state) => state.openPanel);

  /** 同一时刻只展开一行：描述、登录入口与配置表单都收在这里面 */
  const [expandedId, setExpandedId] = useState<MusicSourceId | null>(null);

  // 非阻断错误横幅：同步失败时挂在正常内容上方，不再整块替换列表
  // （本地 store 里本就有的音源数据应当照常显示，仅额外提示上游故障）。
  const errorBanner = error ? (
    <ErrorBanner message={error} onRetry={onRetry}>
      <Button variant="secondary" onClick={resetToDefaults}>
        恢复默认
      </Button>
    </ErrorBanner>
  ) : null;

  // 三态分派（优先级 loading > 横幅 + （空态 | 正常内容））。
  // 错误不再阻断：横幅可与空态或正常矩阵同时出现。
  if (loading) {
    return (
      <div data-skeleton="true" className="space-y-3">
        <LoadingSkeleton count={4} variant="card" />
      </div>
    );
  }

  if (sourceList.length === 0) {
    return (
      <>
        {errorBanner}
        <EmptyState
          title="还没有可用音源"
          description="恢复默认，就能重新管理各个平台"
          actionLabel="恢复默认"
          onAction={resetToDefaults}
        />
      </>
    );
  }

  const sourceById = new Map(sourceList.map((src) => [src.id, src]));

  const statusOf = (src: SingleSourceConfig): StatusKind => {
    if (!isSourceUsable(src.id)) return "idle";
    switch (src.health?.status) {
      case "normal":
        return "ok";
      case "degraded":
        return "warn";
      case "error":
        return "error";
      default:
        return "idle";
    }
  };

  const renderRow = (id: MusicSourceId) => {
    const src = sourceById.get(id);
    if (!src) return null;

    const isNetwork = id !== "local" && id !== "lx_custom";
    const isLogged = isNetwork ? isPlatformLoggedIn(id) : true;
    const isEnabled = src.enabled && isLogged;
    const expanded = expandedId === id;
    const latencyMs = src.health && src.health.latencyMs > 0 ? src.health.latencyMs : undefined;

    const openLogin = () => {
      // 未登录时点击开关 / 登录入口自动定向打开登录弹窗
      setActivePlatform(id as PlatformType);
      closeManagementModal();
      openPanel("accountCenter");
    };

    const handleToggle = () => {
      if (isNetwork && !isLogged) {
        openLogin();
        return;
      }
      toggleSource(id);
    };

    return (
      <SettingRow
        key={id}
        title={src.name}
        badge={!isLogged ? "需登录" : undefined}
        status={statusOf(src)}
        latencyMs={latencyMs}
        description={src.description}
        control={
          <button
            type="button"
            role="switch"
            aria-checked={isEnabled}
            onClick={handleToggle}
            aria-label={`${src.name} 开关`}
            className={sheetStyles.switch}
          />
        }
        expandable
        expanded={expanded}
        onToggle={() => setExpandedId((prev) => (prev === id ? null : id))}
      >
        {/* 以下全部只在展开态渲染，保证默认态每行等高 */}
        <p className="text-body leading-relaxed text-fg-secondary mb-3">{src.description}</p>

        {!isLogged && (
          <div className="flex items-center gap-2 mb-3">
            <Button variant="secondary" onClick={openLogin}>
              去登录
            </Button>
          </div>
        )}

        {isEnabled && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-line text-body">
            <div>
              <label className="text-body text-fg-tertiary block mb-1">想要的音质</label>
              <select
                value={src.qualityPreference}
                onChange={(e) => setSourceQuality(src.id, e.target.value as QualityTier)}
                className="w-full bg-surface-base border border-line rounded-control px-2.5 py-1.5 text-fg text-body focus:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 focus-visible:border-emphasis/50 cursor-pointer"
              >
                {QUALITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-surface-content">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-body text-fg-tertiary block mb-1">
                先后顺序（1 到 10，越小越先用）
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={src.priority}
                onChange={(e) => setSourcePriority(src.id, parseInt(e.target.value, 10) || 1)}
                className="w-full bg-surface-base border border-line rounded-control px-2.5 py-1.5 text-fg text-body focus:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 focus-visible:border-emphasis/50"
              />
            </div>

            <div className="col-span-1 sm:col-span-2">
              <label className="text-body text-fg-tertiary block mb-1">
                自己的接口地址（可以不填）
              </label>
              <input
                type="text"
                placeholder="例如 https://proxy.music.com，不填就用默认的"
                value={src.customApiBase}
                onChange={(e) => setSourceConfig(src.id, { customApiBase: e.target.value })}
                className="w-full bg-surface-base border border-line rounded-control px-2.5 py-1.5 text-fg text-body focus:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 focus-visible:border-emphasis/50 placeholder:text-fg-tertiary"
              />
            </div>
          </div>
        )}
      </SettingRow>
    );
  };
  /** 顶部健康摘要的数据源：与卡片行共用 statusOf，避免两套状态映射口径不一致 */
  const healthRows: HealthRow[] = sourceList.map((src) => ({
    id: src.id,
    name: src.name,
    status: statusOf(src),
    latencyMs:
      src.health.status === "untested" || !src.health.lastChecked ? null : src.health.latencyMs,
  }));

  return (
    <>
      {errorBanner}
      <SourceHealthSummary
        sources={healthRows}
        isDiagnosing={isDiagnosing}
        onRunDiagnose={onRunDiagnose}
      />

      {/* TAB 1: 音源矩阵控制台 */}
      <div className="space-y-5">
        <div className="pt-5">
          <h3 className="text-title font-bold text-fg">播放时去哪里找歌</h3>
          <TextTabs
            label="播放时去哪里找歌"
            value={resolutionMode}
            options={RESOLUTION_MODES}
            onChange={setResolutionMode}
          />
        </div>

        <p className="text-body text-fg-secondary">
          开着 {sourceList.filter((s) => s.enabled).length} 个，共 {sourceList.length} 个
        </p>

        <SettingSection title="官方音源" description="登录后才能放的平台">
          {OFFICIAL_IDS.map(renderRow)}
        </SettingSection>

        <SettingSection title="其他" description="本地音乐和洛雪脚本">
          {EXTENDED_IDS.map(renderRow)}
        </SettingSection>
      </div>
    </>
  );
}
