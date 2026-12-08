"use client";

import { useState, useCallback } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { X, RefreshCw, Plus, Trash2, CheckCircle2, AlertTriangle, Play } from "lucide-react";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { useLiveStoreValue } from "@/hooks/useLiveStoreValue";
import { LXRunner } from "@/lib/sources/lxRunner";
import { ErrorBanner } from "@/components/ui/settings";
import { EmptyState, LoadingSkeleton } from "@/components/shared/Glass";
import { Surface, Button } from "@/components/ui/base";

interface LxScriptsTabProps {
  /** 脚本列表拉取中。缺省（undefined）时保持原有渲染，由外壳 Task 10 接线。 */
  loading?: boolean;
  /** 拉取失败文案。缺省时不渲染错误态。 */
  error?: string | null;
  /** 错误态「重试」回调。缺省时按钮仍渲染但为空操作。 */
  onRetry?: () => void;
}

export function LxScriptsTab({ loading, error, onRetry }: LxScriptsTabProps = {}) {
  const shouldReduceMotion = useReducedMotion() ?? false;
  // 逐个订阅本组件用到的动作；动作是稳定引用。
  const addLXScript = useSourceConfigStore((state) => state.addLXScript);
  const removeLXScript = useSourceConfigStore((state) => state.removeLXScript);
  const toggleLXScript = useSourceConfigStore((state) => state.toggleLXScript);
  // 脚本列表用 SSR-live 选择器读「此刻」的 store（S6-10b，理由同 BackupTab）。
  const lxScripts = useLiveStoreValue(useSourceConfigStore, (state) => state.lxScripts);

  // New script modal form state
  const [showAddScript, setShowAddScript] = useState(false);
  const [newScriptName, setNewScriptName] = useState("");
  const [newScriptAuthor, setNewScriptAuthor] = useState("");
  const [newScriptUrl, setNewScriptUrl] = useState("");
  const [newScriptCode, setNewScriptCode] = useState("");
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [isTestingScript, setIsTestingScript] = useState(false);

  // Test custom script
  const handleTestScript = useCallback(async () => {
    setIsTestingScript(true);
    setTestResult(null);
    let codeToTest = newScriptCode;

    if (newScriptUrl && !newScriptCode) {
      try {
        const res = await fetch(`/api/sources/lx?url=${encodeURIComponent(newScriptUrl)}`);
        const json = await res.json();
        if (json.content) {
          codeToTest = json.content;
          setNewScriptCode(json.content);
        } else {
          setTestResult({ success: false, message: `拉取订阅失败: ${json.message}` });
          setIsTestingScript(false);
          return;
        }
      } catch (e) {
        setTestResult({
          success: false,
          message: `网络请求失败: ${e instanceof Error ? e.message : String(e)}`,
        });
        setIsTestingScript(false);
        return;
      }
    }

    const res = await LXRunner.testScript(codeToTest);
    setTestResult(res);
    setIsTestingScript(false);
  }, [newScriptCode, newScriptUrl]);

  // Add new script
  const handleSaveNewScript = useCallback(() => {
    if (!newScriptName.trim()) return;
    addLXScript({
      name: newScriptName.trim(),
      author: newScriptAuthor.trim() || "自定义开发者",
      version: "1.0.0",
      description: newScriptUrl ? `订阅源: ${newScriptUrl}` : "本地自定义扩展脚本",
      scriptUrl: newScriptUrl.trim() || undefined,
      scriptContent: newScriptCode.trim() || undefined,
      enabled: true,
      supportedActions: ["search", "songUrl", "lyric", "pic"],
    });
    setShowAddScript(false);
    setNewScriptName("");
    setNewScriptAuthor("");
    setNewScriptUrl("");
    setNewScriptCode("");
    setTestResult(null);
  }, [addLXScript, newScriptName, newScriptAuthor, newScriptUrl, newScriptCode]);

  // 非阻断错误横幅：仅提示上游故障，不遮挡本地已有的脚本列表。
  const errorBanner = error ? <ErrorBanner message={error} onRetry={onRetry} /> : null;

  return (
    <>
      {/* TAB 2: 洛雪 / 自定义脚本 */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-body font-semibold text-fg flex items-center gap-2">
              洛雪 / 自定义 JS 脚本扩展引擎
              <span className="px-2 py-0.5 rounded-control text-caption font-mono bg-surface-content text-fg-secondary border border-line">
                {lxScripts.length} 个音源
              </span>
            </h3>
            <p className="text-caption text-fg-tertiary mt-0.5">
              支持执行洛雪 (LX Music) 自定义源脚本与标准 JavaScript 解析器
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {/* 走外壳的 onRetry（即 runSourceSync）：加载态与失败横幅都由外壳统一管理，
                这里不再自行 alert——一是 alert 会阻塞界面，二是失败已经被上方横幅说清楚了。
                同步成功的反馈是列表/计数随之更新。 */}
            <Button
              variant="secondary"
              size="sm"
              onClick={onRetry}
              disabled={loading}
              icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />}
              title="从桌面音源目录一键刷新并载入最新脚本"
            >
              同步本地 4 大音源
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={() => setShowAddScript(true)}
              icon={<Plus className="w-3.5 h-3.5" />}
            >
              添加扩展源
            </Button>
          </div>
        </div>

        {/* Script Add Modal */}
        {showAddScript && (
          <Surface level="content" className="p-4 border border-line space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-body font-semibold text-fg">新建自定义音源脚本</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowAddScript(false)}
                aria-label="关闭新建脚本"
                icon={<X className="w-4 h-4" />}
                className="w-7 h-7 p-0"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-caption text-fg-tertiary block mb-1">源名称 *</label>
                <input
                  type="text"
                  placeholder="例如: 六音无损源 v2"
                  value={newScriptName}
                  onChange={(e) => setNewScriptName(e.target.value)}
                  className="w-full bg-surface-base border border-line rounded-control px-2.5 py-1.5 text-caption text-fg placeholder:text-fg-tertiary focus:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 focus-visible:border-emphasis/50"
                />
              </div>
              <div>
                <label className="text-caption text-fg-tertiary block mb-1">作者 / 版本</label>
                <input
                  type="text"
                  placeholder="例如: LX Dev / 1.0.0"
                  value={newScriptAuthor}
                  onChange={(e) => setNewScriptAuthor(e.target.value)}
                  className="w-full bg-surface-base border border-line rounded-control px-2.5 py-1.5 text-caption text-fg placeholder:text-fg-tertiary focus:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 focus-visible:border-emphasis/50"
                />
              </div>
            </div>

            <div>
              <label className="text-caption text-fg-tertiary block mb-1">
                在线订阅 URL (支持 GitHub / Gitee Raw 链接)
              </label>
              <input
                type="text"
                placeholder="https://raw.githubusercontent.com/.../custom_source.js"
                value={newScriptUrl}
                onChange={(e) => setNewScriptUrl(e.target.value)}
                className="w-full bg-surface-base border border-line rounded-control px-2.5 py-1.5 text-caption text-fg placeholder:text-fg-tertiary focus:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 focus-visible:border-emphasis/50"
              />
            </div>

            <div>
              <label className="text-caption text-fg-tertiary block mb-1">
                本地 JavaScript 代码
              </label>
              <textarea
                rows={4}
                placeholder="module.exports = { search: async function(kw) { ... } };"
                value={newScriptCode}
                onChange={(e) => setNewScriptCode(e.target.value)}
                className="w-full bg-surface-base border border-line rounded-control p-2.5 font-mono text-caption text-fg placeholder:text-fg-tertiary focus:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 focus-visible:border-emphasis/50"
              />
            </div>

            {testResult && (
              <div
                className={`p-2.5 rounded-control text-caption flex items-center gap-2 border border-line bg-surface-base ${
                  testResult.success ? "text-fg" : "text-danger"
                }`}
              >
                {testResult.success ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{testResult.message}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleTestScript}
                disabled={isTestingScript}
                icon={<Play className="w-3 h-3" />}
              >
                {isTestingScript ? "正在测试..." : "测试运行"}
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleSaveNewScript}
                disabled={!newScriptName.trim()}
              >
                保存并启用
              </Button>
            </div>
          </Surface>
        )}

        {/* Script List：三态分派（优先级 loading > 横幅 + （空态 | 列表））。
            标题栏保留在上方，仅替换列表区，保证既有默认渲染不变。
            错误不再阻断：横幅可与空态或正常列表同时出现。 */}
        {loading ? (
          <div data-skeleton="true" className="space-y-3">
            <LoadingSkeleton count={3} variant="card" />
          </div>
        ) : (
          <>
            {errorBanner}
            {lxScripts.length === 0 ? (
              <EmptyState
                title="还没有自定义脚本"
                description="添加洛雪自定义源脚本，或同步本地桌面音源后即可在此管理"
                actionLabel="添加扩展源"
                onAction={() => setShowAddScript(true)}
              />
            ) : (
              <div className="space-y-3">
                {lxScripts.map((script) => (
                  <Surface
                    key={script.id}
                    level="content"
                    className="p-4 border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="break-words text-body font-semibold text-fg">
                          {script.name}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-control text-caption font-mono bg-surface-base border border-line text-fg-secondary">
                          v{script.version}
                        </span>
                        <span className="break-words text-caption text-fg-tertiary">
                          作者: {script.author}
                        </span>
                      </div>
                      <p className="mt-1 break-words text-caption text-fg-secondary">
                        {script.description}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center justify-end gap-3">
                      <button
                        type="button"
                        aria-label={`${script.name} 开关`}
                        onClick={() => toggleLXScript(script.id)}
                        className={`w-10 h-5 rounded-full transition-colors relative cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                          script.enabled ? "bg-emphasis" : "bg-white/15"
                        }`}
                      >
                        <motion.div
                          layout={!shouldReduceMotion}
                          transition={shouldReduceMotion ? { duration: 0 } : undefined}
                          className={`w-3.5 h-3.5 rounded-full absolute top-0.5 ${
                            script.enabled ? "bg-emphasis-contrast right-1" : "bg-fg left-1"
                          }`}
                        />
                      </button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => removeLXScript(script.id)}
                        aria-label="删除"
                        title="删除"
                        icon={<Trash2 className="w-3.5 h-3.5" />}
                        className="w-7 h-7 p-0"
                      />
                    </div>
                  </Surface>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
