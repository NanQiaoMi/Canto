"use client";

import { useState } from "react";
import { AskFirst } from "@/components/paper/AskFirst";
import { Word, sheetStyles } from "@/components/paper/SideSheet";
import { PRESET_SCHEMES, useSourceConfigStore } from "@/store/sourceConfigStore";

export function BackupTab() {
  const activePreset = useSourceConfigStore((state) => state.activePreset);
  const exportConfigJson = useSourceConfigStore((state) => state.exportConfigJson);
  const importConfigJson = useSourceConfigStore((state) => state.importConfigJson);
  const resetToDefaults = useSourceConfigStore((state) => state.resetToDefaults);
  const applyPreset = useSourceConfigStore((state) => state.applyPreset);
  const sources = useSourceConfigStore((state) => state.sources);

  const [text, setText] = useState("");
  const [imported, setImported] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  // 选了方案以后又动过开关或洛雪的音质，就不再算在用
  const isInUse = (scheme: (typeof PRESET_SCHEMES)[number]) =>
    activePreset === scheme.id &&
    Object.values(sources).every((source) => {
      const wanted = scheme.config[source.id];
      return (
        source.id === "local" ||
        !wanted ||
        (wanted.enabled === source.enabled &&
          (source.id !== "lx_custom" || wanted.qualityPreference === source.qualityPreference))
      );
    });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(exportConfigJson());
      setCopied("复制好了，找个地方存起来");
    } catch {
      setCopied("没能复制，浏览器不让用剪贴板");
    }
  };

  return (
    <>
      <h3 className={sheetStyles.group}>现成的方案</h3>
      {PRESET_SCHEMES.map((scheme) => (
        <div key={scheme.id} className={`${sheetStyles.row} py-2`}>
          <div className={sheetStyles.text}>
            <b className={sheetStyles.name}>{scheme.name}</b>
            <span className={sheetStyles.note}>{scheme.description}</span>
          </div>
          {isInUse(scheme) ? (
            <b className="text-spot">在用</b>
          ) : (
            <Word aria-label={`用「${scheme.name}」`} onClick={() => applyPreset(scheme.id)}>
              用这个
            </Word>
          )}
        </div>
      ))}

      <h3 className={sheetStyles.group}>备份音源设置</h3>
      <div className={`${sheetStyles.row} py-2`}>
        <div className={sheetStyles.text}>
          <b className={sheetStyles.name}>复制出来</b>
          <span role="status" className={sheetStyles.note}>
            {copied ?? "开关、接口地址和脚本的名单；换设备时贴回来就行"}
          </span>
        </div>
        <Word onClick={() => void copy()}>复制设置</Word>
      </div>
      <div className="border-t border-line py-4">
        <label>
          <b className={sheetStyles.name}>贴回来</b>
          <textarea
            rows={3}
            spellCheck={false}
            placeholder="把之前复制的设置贴到这里"
            value={text}
            onChange={(event) => setText(event.target.value)}
            className={`${sheetStyles.box} mt-2 font-mono`}
          />
        </label>
        <div className={`${sheetStyles.sub} mt-2`}>
          <span role="status">{imported}</span>
          <Word
            disabled={!text.trim()}
            onClick={() => {
              const isDone = importConfigJson(text);
              setImported(isDone ? "导入好了，已经用上" : "这份内容读不懂，没有导入");
              if (isDone) setText("");
            }}
          >
            导入
          </Word>
        </div>
      </div>
      <div className={`${sheetStyles.row} flex-wrap py-2`}>
        <div className={sheetStyles.text}>
          <b className={sheetStyles.name}>恢复默认</b>
          <span className={sheetStyles.note}>平台的开关和接口地址回到最初，脚本不动</span>
        </div>
        <AskFirst
          label="恢复默认"
          question="各个平台的开关、接口地址和洛雪的音质会回到最初的样子。"
          yes="恢复默认"
          onYes={resetToDefaults}
        />
      </div>
    </>
  );
}
