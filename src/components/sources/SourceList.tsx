"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { AskFirst } from "@/components/paper/AskFirst";
import { Word, sheetStyles } from "@/components/paper/SideSheet";
import { checkLxScript, useLxScriptChecks } from "@/hooks/useLxScriptChecks";
import { LX_PLATFORM_LABELS } from "@/lib/sources/lx/protocol";
import {
  SOURCE_NAMES,
  platformStatus,
  scriptStatus,
  type SourceStatus,
} from "@/lib/sources/sourceStatus";
import { openAccount } from "@/store/actions/accountActions";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { useUserAccountStore, type PlatformType } from "@/store/userAccountStore";
import type { LXCustomScript, MusicSourceId, QualityTier } from "@/types/sourceConfig";
import { AddScript } from "./AddScript";
import styles from "./SourceList.module.css";
import { CircuitBreakerSection } from "./tabs/CircuitBreakerSection";

const PLATFORMS: readonly PlatformType[] = ["netease", "qq", "kugou", "kuwo", "qishui"];

const MODES = [
  ["hybrid_racing", "所有音源一起找，谁快用谁"],
  ["lx_only", "只用洛雪脚本"],
] as const;

const QUALITIES: readonly (readonly [QualityTier, string])[] = [
  ["auto", "跟着脚本来（320k）"],
  ["hires", "高清"],
  ["flac", "无损"],
  ["320k", "较高（320k）"],
  ["128k", "省流量（128k）"],
];

/**
 * 平台的「想要的音质」和「先后顺序」存在设置里，但找歌时没有用到，调了没有效果。
 * 接好后改成 true 就能放回来。
 */
const PLATFORM_ORDER_READY = false;

interface EntryProps {
  name: string;
  status: SourceStatus;
  /** 点开以后的内容；给了就有「详情」 */
  more?: ReactNode;
  moreLabel?: string;
  /** 最右边：开关，或「去登录」 */
  children?: ReactNode;
}

/** 一个来源一行：叫什么、现在能不能用、开关 */
function Entry({ name, status, more, moreLabel = "详情", children }: EntryProps) {
  const [isOpen, setOpen] = useState(false);
  const id = useId();
  return (
    <li data-setting className={styles.entry}>
      <div className={styles.line}>
        <div className={styles.main}>
          <b>{name}</b>
          <p data-tone={status.tone}>{status.text}</p>
        </div>
        {more && (
          <Word
            aria-expanded={isOpen}
            aria-controls={id}
            aria-label={`${name}的${moreLabel}`}
            onClick={() => setOpen(!isOpen)}
          >
            {isOpen ? "收起" : moreLabel}
          </Word>
        )}
        {children}
      </div>
      {more && isOpen && (
        <div id={id} className={styles.more}>
          {more}
        </div>
      )}
    </li>
  );
}

function Switch({ name, on, onFlip }: { name: string; on: boolean; onFlip: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`${name}开关`}
      onClick={onFlip}
      className={sheetStyles.switch}
    />
  );
}

function PlatformEntry({
  id,
  isTesting,
  now,
}: {
  id: PlatformType;
  isTesting: boolean;
  now: number;
}) {
  const source = useSourceConfigStore((state) => state.sources[id]);
  const toggleSource = useSourceConfigStore((state) => state.toggleSource);
  const setSourceConfig = useSourceConfigStore((state) => state.setSourceConfig);
  const setSourcePriority = useSourceConfigStore((state) => state.setSourcePriority);
  const closeManagementModal = useSourceConfigStore((state) => state.closeManagementModal);
  const isLoggedIn = useUserAccountStore((state) => state.isPlatformLoggedIn(id));
  if (!source) return null;
  const name = SOURCE_NAMES[id];
  const canLogin = id !== "qishui";

  return (
    <Entry
      name={name}
      status={platformStatus(source, isLoggedIn, isTesting, now)}
      moreLabel="设置"
      more={
        canLogin &&
        isLoggedIn && (
          <>
            <label>
              <span className={styles.label}>自己的接口地址（可以不填）</span>
              <input
                type="url"
                placeholder="https:// 开头，不填就用自带的"
                value={source.customApiBase}
                onChange={(event) => setSourceConfig(id, { customApiBase: event.target.value })}
                className={sheetStyles.box}
              />
            </label>
            <p className="mt-2 text-soft">
              搜歌时会改走这个地址，登录信息也会发给它，只填自己信得过的。
            </p>
            {PLATFORM_ORDER_READY && (
              <input
                type="number"
                aria-label="先后顺序"
                min={1}
                max={10}
                value={source.priority}
                onChange={(event) => setSourcePriority(id, Number(event.target.value) || 1)}
                className={sheetStyles.box}
              />
            )}
          </>
        )
      }
    >
      {canLogin &&
        (isLoggedIn ? (
          <Switch name={name} on={source.enabled} onFlip={() => toggleSource(id)} />
        ) : (
          <Word
            aria-label={`去登录${name}`}
            onClick={() => {
              closeManagementModal();
              openAccount(id);
            }}
          >
            去登录
          </Word>
        ))}
    </Entry>
  );
}

function ScriptEntry({ script }: { script: LXCustomScript }) {
  const toggleLXScript = useSourceConfigStore((state) => state.toggleLXScript);
  const removeLXScript = useSourceConfigStore((state) => state.removeLXScript);
  const check = useLxScriptChecks()[script.id];
  const failed = check?.result?.platforms.filter((item) => !item.ok) ?? [];
  return (
    <Entry
      name={script.name}
      status={scriptStatus(Boolean(check?.running), check?.result)}
      more={
        <>
          <dl>
            {script.author && (
              <div>
                <dt>作者</dt>
                <dd>{script.author}</dd>
              </div>
            )}
            {script.version && (
              <div>
                <dt>版本</dt>
                <dd>{script.version}</dd>
              </div>
            )}
            {script.description && (
              <div>
                <dt>作者说</dt>
                <dd>{script.description}</dd>
              </div>
            )}
            {failed.map((item) => (
              <div key={item.platform}>
                <dt>{LX_PLATFORM_LABELS[item.platform]}</dt>
                <dd>连不上，{item.message}</dd>
              </div>
            ))}
          </dl>
          <div className={styles.acts}>
            <Word
              aria-label={`试一下 ${script.name}`}
              disabled={check?.running}
              onClick={() => void checkLxScript(script)}
            >
              {check?.running ? "正在试" : "试一下"}
            </Word>
            <AskFirst
              label="删除"
              question={`「${script.name}」会从这台设备上删掉，要再用得重新添加。`}
              yes="删除这个脚本"
              onYes={() => removeLXScript(script.id)}
            />
          </div>
        </>
      }
    >
      <Switch name={script.name} on={script.enabled} onFlip={() => toggleLXScript(script.id)} />
    </Entry>
  );
}

interface SourceListProps {
  isTesting: boolean;
  /** 试完以后的一句话 */
  message: string | null;
  onTest: () => void;
  isLoading: boolean;
  /** 自带的脚本没读到的原因 */
  error: string | null;
  onRetry: () => void;
  /** 打开时直接到洛雪那一段 */
  atScripts?: boolean;
}

/** 所有来源在一张列表里：平台、本地音乐、洛雪脚本 */
export function SourceList({
  isTesting,
  message,
  onTest,
  isLoading,
  error,
  onRetry,
  atScripts,
}: SourceListProps) {
  const sources = useSourceConfigStore((state) => state.sources);
  const lxScripts = useSourceConfigStore((state) => state.lxScripts);
  const resolutionMode = useSourceConfigStore((state) => state.resolutionMode);
  const setResolutionMode = useSourceConfigStore((state) => state.setResolutionMode);
  const toggleSource = useSourceConfigStore((state) => state.toggleSource);
  const toggleLXScript = useSourceConfigStore((state) => state.toggleLXScript);
  const setSourceQuality = useSourceConfigStore((state) => state.setSourceQuality);
  const resetToDefaults = useSourceConfigStore((state) => state.resetToDefaults);
  const checks = useLxScriptChecks();
  const [isAdding, setAdding] = useState(false);
  const [now] = useState(() => Date.now());
  const scriptsRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (atScripts) scriptsRef.current?.scrollIntoView?.({ block: "start" });
  }, [atScripts]);

  // 这一轮开始以后有了结果的脚本
  const [round, setRound] = useState({ isTesting, before: checks });
  if (round.isTesting !== isTesting) setRound({ isTesting, before: checks });
  const tested = new Set(
    lxScripts
      .filter(({ id }) => checks[id]?.result && checks[id].result !== round.before[id]?.result)
      .map(({ id }) => id)
  );

  const lx = sources.lx_custom;
  const isWorking = (id: string) => Boolean(checks[id]?.result?.success);
  const checked = lxScripts.filter((script) => checks[script.id]?.result);
  const workingCount = checked.filter((script) => isWorking(script.id)).length;
  // 试过的里面，开着却用不了的，或能用却关着的
  const toFlip = checked.filter((script) => script.enabled !== isWorking(script.id));
  const isAllChecked = checked.length > 0 && checked.length === lxScripts.length;

  if (Object.keys(sources).length === 0) {
    return (
      <div className="py-6">
        <p>还没有可用的音源。恢复默认，就能重新管理各个平台。</p>
        <p className="mt-3">
          <Word onClick={resetToDefaults}>恢复默认</Word>
        </p>
      </div>
    );
  }

  return (
    <>
      <div className={`${sheetStyles.sub} mb-4`}>
        <span role="status">
          {isTesting
            ? `正在挨个连一次，还有 ${lxScripts.filter((item) => !tested.has(item.id)).length} 个脚本没试`
            : message || "试一遍，就知道现在哪些能用"}
        </span>
        <Word disabled={isTesting} onClick={onTest}>
          全部试一遍
        </Word>
      </div>

      <ul aria-label="平台和本地音乐">
        {PLATFORMS.map((id: PlatformType) => (
          <PlatformEntry key={id} id={id} isTesting={isTesting} now={now} />
        ))}
        {sources.local && (
          <Entry
            name={SOURCE_NAMES.local}
            status={platformStatus(sources.local, true, false, now)}
          />
        )}
      </ul>
      <p className="border-t border-line pt-3 text-soft">
        开关管搜歌时去不去找。放某个平台自己的歌，登录着就会用到它。
      </p>

      <h3 ref={scriptsRef} className={`${sheetStyles.group} scroll-mt-4`}>
        洛雪脚本
      </h3>
      <div className={`${sheetStyles.sub} mb-3 mt-0`}>
        <span>
          {isLoading
            ? "正在读自带的脚本"
            : isAllChecked
              ? workingCount > 0
                ? `试完了，${lxScripts.length} 个里有 ${workingCount} 个能用`
                : "试完了，现在一个都连不上，换个时间再试，或者添加新的脚本"
              : `装了 ${lxScripts.length} 个，开着 ${lxScripts.filter((item) => item.enabled).length} 个`}
        </span>
        <div className={sheetStyles.acts}>
          {isAllChecked && workingCount > 0 && toFlip.length > 0 && (
            <Word onClick={() => toFlip.forEach((script) => toggleLXScript(script.id))}>
              只开能用的 {workingCount} 个
            </Word>
          )}
          <Word aria-expanded={isAdding} onClick={() => setAdding(!isAdding)}>
            添加脚本
          </Word>
        </div>
      </div>
      {error && (
        <p role="alert" className={`${sheetStyles.notice} mb-3`}>
          自带的脚本没读到：{error}。已经装好的照常能用。{" "}
          <Word disabled={isLoading} onClick={onRetry}>
            重试
          </Word>
        </p>
      )}
      {isAdding && <AddScript onClose={() => setAdding(false)} />}
      <ul aria-label="洛雪脚本">
        {lx && (
          <Entry
            name="用洛雪脚本找歌"
            status={{
              tone: "none",
              text: lx.enabled ? "开着，下面开着的脚本都会用上" : "关着，下面的脚本都不会用",
            }}
            moreLabel="音质"
            more={
              <label>
                <span className={styles.label}>想要什么音质，脚本给不出时用它给得出的</span>
                <select
                  value={lx.qualityPreference}
                  onChange={(event) =>
                    setSourceQuality("lx_custom", event.target.value as QualityTier)
                  }
                  className={sheetStyles.box}
                >
                  {QUALITIES.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            }
          >
            <Switch
              name={SOURCE_NAMES.lx_custom}
              on={lx.enabled}
              onFlip={() => toggleSource("lx_custom" satisfies MusicSourceId)}
            />
          </Entry>
        )}
        {lxScripts.map((script) => (
          <ScriptEntry key={script.id} script={script} />
        ))}
      </ul>
      {lxScripts.length === 0 && !isLoading && (
        <p className="py-3 text-soft">还没有脚本，点「添加脚本」贴一个网址进来。</p>
      )}

      <h3 className={sheetStyles.group}>放歌时去哪里找</h3>
      <TextTabs
        label="放歌时去哪里找"
        value={resolutionMode}
        options={MODES}
        onChange={setResolutionMode}
      />

      <CircuitBreakerSection key={String(isTesting)} />
    </>
  );
}
