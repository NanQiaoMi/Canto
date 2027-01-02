"use client";

import React, { useState } from "react";
import { PickRow, saveBlob } from "@/components/audio/AudioTool";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { SwitchRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import { normalizePersistedAIConfig } from "@/store/ai/helpers";
import type { AIConfig } from "@/store/aiStore";

interface AITransferProps {
  configs: AIConfig[];
  onImport: (configs: AIConfig[], mode: "merge" | "overwrite") => void;
}

/** 把填好的 AI 服务存成文件，或从文件里读回来 */
export const AITransfer: React.FC<AITransferProps> = ({ configs, onImport }) => {
  const [view, setView] = useState<"export" | "import">("export");
  const [includeKeys, setIncludeKeys] = useState(false);
  const [copyState, setCopyState] = useState("复制");
  const [text, setText] = useState("");
  const [mode, setMode] = useState<"merge" | "overwrite">("merge");
  const [error, setError] = useState<string | null>(null);

  const exported = JSON.stringify(
    configs.map((config) => ({
      ...config,
      apiKey: includeKeys ? config.apiKey : config.apiKey ? "sk-••••••••" : "",
      status: "idle",
    })),
    null,
    2
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(exported);
      setCopyState("已复制");
    } catch {
      setCopyState("没复制成");
    }
    setTimeout(() => setCopyState("复制"), 1800);
  };

  const runImport = () => {
    setError(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text.trim());
    } catch {
      setError("这段文字读不出来。要从「导出」里原样复制，开头和结尾都不能少。");
      return;
    }
    const list = (Array.isArray(parsed) ? parsed : [parsed])
      .map(normalizePersistedAIConfig)
      .filter((config): config is AIConfig => config !== null)
      .map((config) => {
        // 导出时没带密钥的，留着这台设备上已经填好的那一把
        if (config.apiKey && !config.apiKey.includes("•")) return config;
        return { ...config, apiKey: configs.find((c) => c.id === config.id)?.apiKey ?? "" };
      });
    if (list.length === 0) {
      setError("里面没有能用的 AI 服务。");
      return;
    }
    onImport(list, mode);
  };

  return (
    <>
      <div className="my-4 shrink-0">
        <TextTabs
          label="导入还是导出"
          value={view}
          options={[
            ["export", "导出"],
            ["import", "导入"],
          ]}
          onChange={setView}
        />
      </div>
      {view === "export" ? (
        <>
          <div className={sheetStyles.body}>
            <SwitchRow
              label="连密钥一起导出"
              note="关着的时候，密钥会用圆点代替"
              checked={includeKeys}
              onChange={setIncludeKeys}
            />
            {includeKeys && (
              <p className={`${sheetStyles.notice} my-3`}>
                文件里有真的密钥，别人拿到就能用你的额度。
              </p>
            )}
            <textarea
              readOnly
              rows={12}
              aria-label="要导出的内容"
              value={exported}
              className={`${sheetStyles.box} mt-3 min-h-[180px] flex-1 resize-none text-body`}
            />
          </div>
          <div className={sheetStyles.foot}>
            <Word onClick={() => void copy()}>{copyState}</Word>
            <button
              type="button"
              className={sheetStyles.solid}
              onClick={() =>
                saveBlob(
                  new Blob([exported], { type: "application/json" }),
                  `mimi-ai-configs-${new Date().toISOString().slice(0, 10)}.json`
                )
              }
            >
              存成文件
            </button>
          </div>
        </>
      ) : (
        <>
          <div className={sheetStyles.body}>
            <textarea
              rows={10}
              aria-label="导出过的内容"
              placeholder="把导出过的内容粘贴到这里"
              value={text}
              onChange={(event) => setText(event.target.value)}
              className={`${sheetStyles.box} min-h-[180px] shrink-0 resize-none text-body`}
            />
            {error && (
              <p role="alert" className="mt-3 text-danger">
                {error}
              </p>
            )}
            <h3 className={sheetStyles.group}>怎么放进来</h3>
            <PickRow
              title="加到现有的里面"
              note="同一个会被换成新的，其他不动"
              picked={mode === "merge"}
              onClick={() => setMode("merge")}
            />
            <PickRow
              title="全部换掉"
              note="现在填好的都会被替换"
              picked={mode === "overwrite"}
              onClick={() => setMode("overwrite")}
            />
          </div>
          <div className={`${sheetStyles.foot} !justify-end`}>
            <button
              type="button"
              className={sheetStyles.solid}
              disabled={!text.trim()}
              onClick={runImport}
            >
              导入
            </button>
          </div>
        </>
      )}
    </>
  );
};
