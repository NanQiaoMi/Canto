"use client";

import React, { useState } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { Word, sheetStyles } from "@/components/paper/SideSheet";
import type { AIConfig } from "@/store/aiStore";
import { AIAdvancedNetworkTab } from "./tabs/AIAdvancedNetworkTab";
import { AIConnectionTab } from "./tabs/AIConnectionTab";
import { AIParametersTab } from "./tabs/AIParametersTab";
import { AIPlaygroundTab } from "./tabs/AIPlaygroundTab";

interface AIDetailTabsProps {
  config: AIConfig;
  onUpdate: (updates: Partial<AIConfig>) => void;
  onTest: () => void;
  onDuplicate: () => void;
  /** 只剩一家时不能删 */
  onDelete?: () => void;
  onFetchModels: () => Promise<string[]>;
  availableModels: string[];
  isFetchingModels: boolean;
  isActive: boolean;
  onActivate: () => void;
}

const TABS = [
  ["connection", "连接"],
  ["parameters", "回答方式"],
  ["playground", "试一试"],
  ["network", "备用和网络"],
] as const;

/** 展开的那一家：四页设置 */
export const AIDetailTabs: React.FC<AIDetailTabsProps> = ({
  config,
  onUpdate,
  onTest,
  onDuplicate,
  onDelete,
  onFetchModels,
  availableModels,
  isFetchingModels,
  isActive,
  onActivate,
}) => {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("connection");
  const [isDeleting, setIsDeleting] = useState(false);

  return (
    <section aria-label={config.name} className="shrink-0 border-l-4 border-spot pb-8 pl-5">
      <div className={`${sheetStyles.acts} pb-4 pt-2`}>
        {isDeleting && onDelete ? (
          <>
            <span className="w-full">连同填的密钥一起删掉，找不回来。</span>
            <Word onClick={() => setIsDeleting(false)}>不删了</Word>
            <Word className="text-danger" onClick={onDelete}>
              删掉
            </Word>
          </>
        ) : (
          <>
            {!isActive && <Word onClick={onActivate}>用这个</Word>}
            <Word onClick={onTest} disabled={config.status === "testing"}>
              {config.status === "testing" ? "正在测" : "测一下能不能连上"}
            </Word>
            <Word onClick={onDuplicate}>复制一份</Word>
            {onDelete && <Word onClick={() => setIsDeleting(true)}>删除</Word>}
          </>
        )}
      </div>

      {config.keyRejectedAt ? (
        <p className="mb-4 text-warning">
          你填写的密钥已被拒绝，现在靠服务端自带的密钥顶着。在下面换一把，或清空后一直用自带的。
        </p>
      ) : null}

      <TextTabs label="这一家的设置" value={tab} options={TABS} onChange={setTab} />

      {tab === "connection" && (
        <AIConnectionTab
          config={config}
          onUpdate={onUpdate}
          onFetchModels={onFetchModels}
          availableModels={availableModels}
          isFetchingModels={isFetchingModels}
        />
      )}
      {tab === "parameters" && <AIParametersTab config={config} onUpdate={onUpdate} />}
      {tab === "playground" && <AIPlaygroundTab config={config} />}
      {tab === "network" && <AIAdvancedNetworkTab config={config} onUpdate={onUpdate} />}
    </section>
  );
};
