"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { RefreshCw, Zap, Lock } from "lucide-react";
import { useSourceConfigStore, isSourceUsable } from "@/store/sourceConfigStore";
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
import { EmptyState, LoadingSkeleton } from "@/components/shared/Glass";
import { Surface, Button } from "@/components/ui/base";

const QUALITY_OPTIONS: { value: QualityTier; label: string; tag: string }[] = [
  { value: "auto", label: "自适应最高 (Auto)", tag: "AUTO" },
  { value: "hires", label: "母带 Hi-Res / DSD", tag: "HI-RES" },
  { value: "flac", label: "无损 FLAC (96k/24bit)", tag: "FLAC" },
  { value: "320k", label: "极高品 320kbps", tag: "320K" },
  { value: "128k", label: "标准 128kbps (省流)", tag: "128K" },
];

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
  const shouldReduceMotion = useReducedMotion() ?? false;
  const resolutionMode = useSourceConfigStore((state) => state.resolutionMode);
  const setResolutionMode = useSourceConfigStore((state) => state.setResolutionMode);
  const toggleSource = useSourceConfigStore((state) => state.toggleSource);
  const setSourceQuality = useSourceConfigStore((state) => state.setSourceQuality);
  const setSourcePriority = useSourceConfigStore((state) => state.setSourcePriority);
  const setSourceConfig = useSourceConfigStore((state) => state.setSourceConfig);
  const resetToDefaults = useSourceConfigStore((state) => state.resetToDefaults);
  const setActivePlatform = useUserAccountStore((state) => state.setActivePlatform);
  const setIsAccountModalOpen = useUserAccountStore((state) => state.setIsAccountModalOpen);

  /** 同一时刻只展开一行：描述、登录入口与配置表单都收在这里面 */
  const [expandedId, setExpandedId] = useState<MusicSourceId | null>(null);

  // 非阻断错误横幅：同步失败时挂在正常内容上方，不再整块替换列表
  // （本地 store 里本就有的音源数据应当照常显示，仅额外提示上游故障）。
  const errorBanner = error ? (
    <ErrorBanner message={error} onRetry={onRetry}>
      <Button variant="secondary" size="sm" onClick={resetToDefaults}>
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
          description="导入或恢复默认配置后即可管理 7 大平台通道"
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
      setIsAccountModalOpen(true);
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
            onClick={handleToggle}
            aria-label={`${src.name} 开关`}
            className={`w-11 h-6 rounded-full border transition-all relative cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
              isEnabled
                ? "border-emerald-400/40 bg-emerald-500/25 shadow-glow"
                : "border-line bg-white/10"
            }`}
          >
            <motion.div
              layout={!shouldReduceMotion}
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 500, damping: 30 }
              }
              className={`w-4 h-4 rounded-full absolute top-0.5 ${
                isEnabled ? "bg-success right-1" : "bg-fg-secondary left-1"
              }`}
            />
          </button>
        }
        expandable
        expanded={expanded}
        onToggle={() => setExpandedId((prev) => (prev === id ? null : id))}
      >
        {/* 以下全部只在展开态渲染，保证默认态每行等高 */}
        <p className="text-caption leading-relaxed text-fg-secondary mb-3">{src.description}</p>

        {!isLogged && (
          <div className="flex items-center gap-2 mb-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={openLogin}
              icon={<Lock className="w-3 h-3" />}
            >
              去登录
            </Button>
          </div>
        )}

        {isEnabled && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-line text-caption">
            <div>
              <label className="text-caption text-fg-tertiary block mb-1">音质偏好</label>
              <select
                value={src.qualityPreference}
                onChange={(e) => setSourceQuality(src.id, e.target.value as QualityTier)}
                className="w-full bg-surface-base border border-line rounded-control px-2.5 py-1.5 text-fg text-caption focus:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 focus-visible:border-emphasis/50 cursor-pointer"
              >
                {QUALITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-surface-content">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-caption text-fg-tertiary block mb-1">抢答优先级 (1-10)</label>
              <input
                type="number"
                min={1}
                max={10}
                value={src.priority}
                onChange={(e) => setSourcePriority(src.id, parseInt(e.target.value, 10) || 1)}
                className="w-full bg-surface-base border border-line rounded-control px-2.5 py-1.5 text-fg text-caption focus:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 focus-visible:border-emphasis/50"
              />
            </div>

            <div className="col-span-1 sm:col-span-2">
              <label className="text-caption text-fg-tertiary block mb-1">
                自定义镜像 / 反代 API 基址 (可选)
              </label>
              <input
                type="text"
                placeholder="留空使用默认服务端代理 (如 https://proxy.music.com)"
                value={src.customApiBase}
                onChange={(e) => setSourceConfig(src.id, { customApiBase: e.target.value })}
                className="w-full bg-surface-base border border-line rounded-control px-2.5 py-1.5 text-fg text-caption focus:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 focus-visible:border-emphasis/50 placeholder:text-fg-tertiary"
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
        {/* 解析链路通道选择器 */}
        <Surface
          level="content"
          className="relative overflow-hidden p-4 border border-line-strong shadow-raise backdrop-blur-glass flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white/[0.04] to-transparent"
          />
          <div className="relative">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-warning" />
              <span className="text-body font-semibold text-fg">核心播放链路模式</span>
            </div>
            <p className="text-caption text-fg-tertiary mt-1">
              选择歌曲播放时的底层音源嗅探与解析策略
            </p>
          </div>

          <div className="relative flex items-center bg-surface-base border border-line p-1 rounded-card shrink-0">
            <button
              type="button"
              onClick={() => setResolutionMode("hybrid_racing")}
              className={`px-3 py-1.5 rounded-control text-caption transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                resolutionMode === "hybrid_racing"
                  ? "bg-emphasis text-emphasis-contrast font-semibold shadow-glow"
                  : "text-fg-secondary font-medium hover:text-fg"
              }`}
            >
              通道一：全网聚合竞速
            </button>
            <button
              type="button"
              onClick={() => setResolutionMode("lx_only")}
              className={`px-3 py-1.5 rounded-control text-caption transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                resolutionMode === "lx_only"
                  ? "bg-emphasis text-emphasis-contrast font-semibold shadow-glow"
                  : "text-fg-secondary font-medium hover:text-fg"
              }`}
            >
              通道二：洛雪音源专属
            </button>
          </div>
        </Surface>

        <div className="flex items-center justify-between">
          <span className="text-caption text-fg-tertiary font-medium">
            已启用{" "}
            <span className="font-mono text-success">
              {sourceList.filter((s) => s.enabled).length}
            </span>{" "}
            / {sourceList.length} 个音源通道
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={onRunDiagnose}
              disabled={isDiagnosing}
              icon={<RefreshCw className={`w-3 h-3 ${isDiagnosing ? "animate-spin" : ""}`} />}
            >
              实时测速
            </Button>
          </div>
        </div>

        <SettingSection title="官方音源" description="需要登录后才能解码的平台">
          {OFFICIAL_IDS.map(renderRow)}
        </SettingSection>

        <SettingSection title="扩展" description="本地母带与洛雪自定义脚本">
          {EXTENDED_IDS.map(renderRow)}
        </SettingSection>
      </div>
    </>
  );
}
