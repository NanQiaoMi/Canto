"use client";

import { useState, useCallback } from "react";
import { sheetStyles } from "@/components/paper/SideSheet";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { useLiveStoreValue } from "@/hooks/useLiveStoreValue";
import {
  checkLxScript,
  checkLxScripts,
  useLxScriptChecks,
  type LxScriptCheckState,
} from "@/hooks/useLxScriptChecks";
import { closeLxScriptHost } from "@/lib/sources/lx/scriptHost";
import { parseLxScriptMeta } from "@/lib/sources/lx/scriptMeta";
import { LX_PLATFORM_LABELS } from "@/lib/sources/lx/protocol";
import { LXRunner } from "@/lib/sources/lxRunner";
import { ErrorBanner } from "@/components/ui/settings";
import { EmptyState } from "@/components/shared/Glass/EmptyState";
import { LoadingSkeleton } from "@/components/shared/Glass/LoadingSkeleton";
import { Button } from "@/components/ui/base";

interface LxScriptsTabProps {
  /** 脚本列表拉取中。缺省（undefined）时保持原有渲染，由外壳 Task 10 接线。 */
  loading?: boolean;
  /** 拉取失败文案。缺省时不渲染错误态。 */
  error?: string | null;
  /** 错误态「重试」回调。缺省时按钮仍渲染但为空操作。 */
  onRetry?: () => void;
}

/** 还没保存的脚本试运行时用的临时编号 */
const DRAFT_SCRIPT_KEY = "draft";

export function LxScriptsTab({ loading, error, onRetry }: LxScriptsTabProps = {}) {
  // 逐个订阅本组件用到的动作；动作是稳定引用。
  const addLXScript = useSourceConfigStore((state) => state.addLXScript);
  const removeLXScript = useSourceConfigStore((state) => state.removeLXScript);
  const toggleLXScript = useSourceConfigStore((state) => state.toggleLXScript);
  // 脚本列表用 SSR-live 选择器读「此刻」的 store（S6-10b，理由同 BackupTab）。
  const lxScripts = useLiveStoreValue(useSourceConfigStore, (state) => state.lxScripts);

  const checks = useLxScriptChecks();
  const [isCheckingAll, setIsCheckingAll] = useState(false);
  const handleCheckAll = useCallback(async () => {
    setIsCheckingAll(true);
    await checkLxScripts(lxScripts);
    setIsCheckingAll(false);
  }, [lxScripts]);

  // 全部试完后，一次把能用的打开、用不了的关掉
  const checkedAll =
    !isCheckingAll &&
    lxScripts.length > 0 &&
    lxScripts.every((script) => checks[script.id]?.result && !checks[script.id].running);
  const isWorking = (id: string) => Boolean(checks[id]?.result?.success);
  const workingCount = lxScripts.filter((script) => isWorking(script.id)).length;
  const needsSwitch = lxScripts.filter((script) => script.enabled !== isWorking(script.id));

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
          setTestResult({ success: false, message: `没能读到这个网址：${json.message}` });
          setIsTestingScript(false);
          return;
        }
      } catch (e) {
        setTestResult({
          success: false,
          message: `没连上这个网址：${e instanceof Error ? e.message : String(e)}`,
        });
        setIsTestingScript(false);
        return;
      }
    }

    const meta = parseLxScriptMeta(codeToTest);
    setNewScriptName((name) => name || meta.name);
    setNewScriptAuthor((author) => author || meta.author);
    const res = await LXRunner.checkScript(DRAFT_SCRIPT_KEY, codeToTest);
    closeLxScriptHost(DRAFT_SCRIPT_KEY);
    setTestResult(res);
    setIsTestingScript(false);
  }, [newScriptCode, newScriptUrl]);

  // Add new script
  const handleSaveNewScript = useCallback(() => {
    if (!newScriptName.trim()) return;
    const meta = parseLxScriptMeta(newScriptCode);
    addLXScript({
      name: newScriptName.trim(),
      author: newScriptAuthor.trim() || "没有写作者",
      version: meta.version || "1.0.0",
      description: meta.description || (newScriptUrl ? `来自 ${newScriptUrl}` : "自己添加的脚本"),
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
            <h3 className="text-subhead font-semibold text-fg flex items-center gap-2">
              已装 {lxScripts.length} 个脚本
            </h3>
            <p className="text-body text-fg-tertiary mt-0.5">洛雪音乐的自定义源可以直接拿来用</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* 走外壳的 onRetry（即 runSourceSync）：加载态与失败横幅都由外壳统一管理，
                这里不再自行 alert——一是 alert 会阻塞界面，二是失败已经被上方横幅说清楚了。
                同步成功的反馈是列表/计数随之更新。 */}
            <Button
              variant="secondary"
              onClick={onRetry}
              disabled={loading}
              title="重新读取自带的脚本"
            >
              重新读取自带脚本
            </Button>

            <Button
              variant="secondary"
              onClick={handleCheckAll}
              disabled={loading || isCheckingAll || lxScripts.length === 0}
            >
              {isCheckingAll ? "正在试" : "全部试一遍"}
            </Button>

            <Button variant="primary" onClick={() => setShowAddScript(true)}>
              添加脚本
            </Button>
          </div>
        </div>

        {checkedAll && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <p className="text-body text-fg" role="status">
              {workingCount > 0
                ? `试完了，${workingCount} 个能用，${lxScripts.length - workingCount} 个连不上`
                : "试完了，现在一个都连不上，换个时间再试，或者添加新的脚本"}
            </p>
            {workingCount > 0 && needsSwitch.length > 0 && (
              <Button
                variant="primary"
                onClick={() => needsSwitch.forEach((script) => toggleLXScript(script.id))}
              >
                只开能用的 {workingCount} 个
              </Button>
            )}
          </div>
        )}

        {/* Script Add Modal */}
        {showAddScript && (
          <div className="space-y-4 border-y border-line py-5">
            <div className="flex items-center justify-between">
              <span className="text-subhead font-semibold text-fg">添加脚本</span>
              <Button variant="ghost" onClick={() => setShowAddScript(false)}>
                先不加
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-body text-fg-tertiary block mb-1">名字</label>
                <input
                  type="text"
                  placeholder="例如 六音"
                  value={newScriptName}
                  onChange={(e) => setNewScriptName(e.target.value)}
                  className="w-full bg-surface-base border border-line rounded-control px-2.5 py-1.5 text-body text-fg placeholder:text-fg-tertiary focus:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 focus-visible:border-emphasis/50"
                />
              </div>
              <div>
                <label className="text-body text-fg-tertiary block mb-1">作者（可以不填）</label>
                <input
                  type="text"
                  placeholder=""
                  value={newScriptAuthor}
                  onChange={(e) => setNewScriptAuthor(e.target.value)}
                  className="w-full bg-surface-base border border-line rounded-control px-2.5 py-1.5 text-body text-fg placeholder:text-fg-tertiary focus:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 focus-visible:border-emphasis/50"
                />
              </div>
            </div>

            <div>
              <label className="text-body text-fg-tertiary block mb-1">脚本网址</label>
              <input
                type="text"
                placeholder="https://raw.githubusercontent.com/.../custom_source.js"
                value={newScriptUrl}
                onChange={(e) => setNewScriptUrl(e.target.value)}
                className="w-full bg-surface-base border border-line rounded-control px-2.5 py-1.5 text-body text-fg placeholder:text-fg-tertiary focus:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 focus-visible:border-emphasis/50"
              />
            </div>

            <div>
              <label className="text-body text-fg-tertiary block mb-1">或者直接贴脚本内容</label>
              <textarea
                rows={4}
                placeholder="module.exports = { search: async function(kw) { ... } };"
                value={newScriptCode}
                onChange={(e) => setNewScriptCode(e.target.value)}
                className="w-full bg-surface-base border border-line rounded-control p-2.5 font-mono text-body text-fg placeholder:text-fg-tertiary focus:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 focus-visible:border-emphasis/50"
              />
            </div>

            {testResult && (
              <div className={`text-subhead ${testResult.success ? "text-fg" : "text-danger"}`}>
                <span>{testResult.message}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 ">
              <Button variant="secondary" onClick={handleTestScript} disabled={isTestingScript}>
                {isTestingScript ? "正在试" : "先试一下"}
              </Button>
              <Button
                variant="primary"
                onClick={handleSaveNewScript}
                disabled={!newScriptName.trim()}
              >
                保存并启用
              </Button>
            </div>
          </div>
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
                title="还没有脚本"
                description="添加一个洛雪脚本，或者重新读取自带的脚本"
                actionLabel="添加脚本"
                onAction={() => setShowAddScript(true)}
              />
            ) : (
              <div>
                {lxScripts.map((script) => (
                  <div
                    key={script.id}
                    className="border-t border-line py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="break-words text-subhead font-semibold text-fg">
                          {script.name}
                        </span>
                        <span className="text-body text-fg-secondary">
                          {/^\d/.test(script.version) ? `v${script.version}` : script.version}
                        </span>
                        <span className="break-words text-body text-fg-tertiary">
                          {script.author}
                        </span>
                      </div>
                      <p className="mt-1 break-words text-body text-fg-secondary">
                        {script.description}
                      </p>
                      <ScriptCheckLine check={checks[script.id]} />
                    </div>

                    <div className="flex shrink-0 items-center justify-end gap-3">
                      <Button
                        variant="secondary"
                        onClick={() => void checkLxScript(script)}
                        disabled={checks[script.id]?.running}
                        aria-label={`试连接 ${script.name}`}
                      >
                        {checks[script.id]?.running ? "正在试" : "试连接"}
                      </Button>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={script.enabled}
                        aria-label={`${script.name} 开关`}
                        onClick={() => toggleLXScript(script.id)}
                        className={sheetStyles.switch}
                      />
                      <Button
                        variant="danger"
                        onClick={() => removeLXScript(script.id)}
                        aria-label={`删除 ${script.name}`}
                      >
                        删除
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

/** 一行说清这个脚本现在能不能用，哪个平台能用、不能用的原因是什么 */
function ScriptCheckLine({ check }: { check: LxScriptCheckState | undefined }) {
  if (!check?.result) return null;
  const { success, message, platforms } = check.result;
  const failed = platforms.filter((item) => !item.ok);
  return (
    <div className="mt-1 text-body" role="status">
      <p className={success ? "text-success" : "text-danger"}>{message}</p>
      {failed.length > 0 && (
        <details className="mt-1 text-fg-tertiary">
          <summary className="cursor-pointer py-1">{failed.length} 个平台没连上</summary>
          <ul className="space-y-1 pt-1">
            {failed.map((item) => (
              <li key={item.platform} className="break-words">
                {LX_PLATFORM_LABELS[item.platform]}：{item.message}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
