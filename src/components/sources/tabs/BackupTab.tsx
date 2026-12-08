"use client";

import { useState, useCallback } from "react";
import { Download, RotateCcw } from "lucide-react";
import { useSourceConfigStore, PRESET_SCHEMES } from "@/store/sourceConfigStore";
import { useLiveStoreValue } from "@/hooks/useLiveStoreValue";
import { ErrorBanner } from "@/components/ui/settings";
import { EmptyState, LoadingSkeleton } from "@/components/shared/Glass";
import { Surface, Button } from "@/components/ui/base";

interface BackupTabProps {
  /** 预设/备份数据拉取中。缺省（undefined）时保持原有渲染，由外壳 Task 10 接线。 */
  loading?: boolean;
  /** 拉取失败文案。缺省时不渲染错误态。 */
  error?: string | null;
  /** 错误态「重试」回调。缺省时按钮仍渲染但为空操作。 */
  onRetry?: () => void;
}

export function BackupTab({ loading, error, onRetry }: BackupTabProps = {}) {
  // 逐个订阅本组件用到的字段；动作是稳定引用。
  const activePreset = useSourceConfigStore((state) => state.activePreset);
  const exportConfigJson = useSourceConfigStore((state) => state.exportConfigJson);
  const importConfigJson = useSourceConfigStore((state) => state.importConfigJson);
  const resetToDefaults = useSourceConfigStore((state) => state.resetToDefaults);
  const applyPreset = useSourceConfigStore((state) => state.applyPreset);
  // 音源表用 SSR-live 选择器读「此刻」的 store：renderToStaticMarkup 下 zustand
  // 原生 hook 的服务端快照取自 getInitialState，空态判据会失真（S6-10b）。
  const sources = useLiveStoreValue(useSourceConfigStore, (state) => state.sources);

  const [importJsonText, setImportJsonText] = useState("");
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState(false);

  // Copy JSON config
  const handleCopyConfig = useCallback(() => {
    const json = exportConfigJson();
    navigator.clipboard.writeText(json);
    setCopyFeedback(true);
    setTimeout(() => setCopyFeedback(false), 2000);
  }, [exportConfigJson]);

  // Import JSON config
  const handleImportConfig = useCallback(() => {
    if (!importJsonText.trim()) return;
    const ok = importConfigJson(importJsonText);
    if (ok) {
      setImportFeedback("配置方案导入成功，已应用最新音源设置。");
      setImportJsonText("");
    } else {
      setImportFeedback("JSON 格式错误或缺少必填字段，导入失败。");
    }
  }, [importConfigJson, importJsonText]);

  // 三态分派（优先级 loading > 横幅 + （空态 | 正常）），全部由可选 props / 本组件 sources 推导。
  // 错误不再阻断：横幅可与空态或正常备份面板同时出现。
  if (loading) {
    return (
      <div data-skeleton="true" className="space-y-3">
        <LoadingSkeleton count={4} variant="card" />
      </div>
    );
  }

  const errorBanner = error ? <ErrorBanner message={error} onRetry={onRetry} /> : null;

  if (Object.keys(sources).length === 0) {
    return (
      <>
        {errorBanner}
        <EmptyState
          title="还没有任何可用音源"
          description="恢复默认配置后即可套用预设方案并导出备份"
          actionLabel="恢复默认"
          onAction={resetToDefaults}
        />
      </>
    );
  }

  return (
    <>
      {errorBanner}
      {/* TAB 4: 预设方案与备份 */}
      <div className="space-y-5">
        <div>
          <h3 className="text-body font-semibold text-fg mb-2.5">开箱即用预设方案</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {PRESET_SCHEMES.map((scheme) => {
              const isActive = activePreset === scheme.id;
              return (
                <Surface
                  key={scheme.id}
                  level="content"
                  className={`p-4 border flex flex-col justify-between gap-3 transition-colors ${
                    isActive ? "border-emphasis/40" : "border-line"
                  }`}
                >
                  <div>
                    <div className="text-body font-semibold text-fg">{scheme.name}</div>
                    <p className="text-caption text-fg-tertiary mt-1 leading-relaxed">
                      {scheme.description}
                    </p>
                  </div>
                  <Button
                    variant={isActive ? "primary" : "secondary"}
                    size="sm"
                    onClick={() => applyPreset(scheme.id)}
                    className="w-full"
                  >
                    {isActive ? "当前使用中" : "应用此方案"}
                  </Button>
                </Surface>
              );
            })}
          </div>
        </div>

        {/* Export & Import */}
        <Surface level="content" className="p-4 border border-line space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-body font-semibold text-fg">配置备份与导入导出</h4>
              <p className="text-caption text-fg-tertiary">
                支持将当前 7 大音源配置方案导出为 JSON 备份
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleCopyConfig}
                icon={<Download className="w-3.5 h-3.5" />}
              >
                {copyFeedback ? "已复制到剪贴板" : "一键导出 JSON"}
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={resetToDefaults}
                icon={<RotateCcw className="w-3.5 h-3.5" />}
              >
                恢复出厂设置
              </Button>
            </div>
          </div>

          <div>
            <textarea
              rows={3}
              placeholder="粘贴外部 JSON 配置文件并点击导入..."
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              className="w-full bg-surface-base border border-line rounded-control p-2.5 font-mono text-caption text-fg placeholder:text-fg-tertiary focus:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 focus-visible:border-emphasis/50"
            />
            <div className="flex items-center justify-between mt-2 gap-3">
              <span className="text-caption text-fg-secondary">{importFeedback}</span>
              <Button
                variant="primary"
                size="sm"
                onClick={handleImportConfig}
                disabled={!importJsonText.trim()}
              >
                导入并应用配置
              </Button>
            </div>
          </div>
        </Surface>
      </div>
    </>
  );
}
