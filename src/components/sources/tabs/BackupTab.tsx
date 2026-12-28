"use client";

import { useState, useCallback } from "react";
import { useSourceConfigStore, PRESET_SCHEMES } from "@/store/sourceConfigStore";
import { useLiveStoreValue } from "@/hooks/useLiveStoreValue";
import { ErrorBanner } from "@/components/ui/settings";
import { EmptyState } from "@/components/shared/Glass/EmptyState";
import { LoadingSkeleton } from "@/components/shared/Glass/LoadingSkeleton";
import { Button } from "@/components/ui/base";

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
      setImportFeedback("导入好了，已经用上。");
      setImportJsonText("");
    } else {
      setImportFeedback("这份内容读不懂，没有导入。");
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
          description="恢复默认，就能选方案和导出"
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
          <h3 className="text-subhead font-semibold text-fg mb-2.5">现成的方案</h3>
          <div className="">
            {PRESET_SCHEMES.map((scheme) => {
              const isActive = activePreset === scheme.id;
              return (
                <div
                  key={scheme.id}
                  className="flex items-center justify-between gap-5 border-t border-line py-3"
                >
                  <div>
                    <div className="text-subhead font-semibold text-fg">{scheme.name}</div>
                    <p className="text-body text-fg-tertiary mt-1 leading-relaxed">
                      {scheme.description}
                    </p>
                  </div>
                  <Button
                    variant={isActive ? "primary" : "secondary"}
                    onClick={() => applyPreset(scheme.id)}
                    className="shrink-0"
                  >
                    {isActive ? "正在用" : "用这个"}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Export & Import */}
        <div className="space-y-3 border-t border-line pt-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-subhead font-semibold text-fg">备份音源设置</h4>
              <p className="text-body text-fg-tertiary">复制出来存好，换电脑时贴回来就行</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button variant="secondary" onClick={handleCopyConfig}>
                {copyFeedback ? "已复制" : "复制设置"}
              </Button>
              <Button variant="danger" onClick={resetToDefaults}>
                恢复默认
              </Button>
            </div>
          </div>

          <div>
            <textarea
              rows={3}
              placeholder="把之前复制的设置贴到这里"
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              className="w-full bg-surface-base border border-line rounded-control p-2.5 font-mono text-body text-fg placeholder:text-fg-tertiary focus:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 focus-visible:border-emphasis/50"
            />
            <div className="flex items-center justify-between mt-2 gap-3">
              <span className="text-body text-fg-secondary">{importFeedback}</span>
              <Button
                variant="primary"
                onClick={handleImportConfig}
                disabled={!importJsonText.trim()}
              >
                导入
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
