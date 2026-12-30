"use client";

import { useState } from "react";
import { Word, sheetStyles } from "@/components/paper/SideSheet";
import { LXRunner, type LxScriptCheck } from "@/lib/sources/lxRunner";
import { closeLxScriptHost } from "@/lib/sources/lx/scriptHost";
import { parseLxScriptMeta } from "@/lib/sources/lx/scriptMeta";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import styles from "./SourceList.module.css";

/** 还没保存的脚本试运行时用的临时编号 */
const DRAFT_SCRIPT_KEY = "draft";

const failed = (message: string): LxScriptCheck => ({ success: false, message, platforms: [] });

export function AddScript({ onClose }: { onClose: () => void }) {
  const addLXScript = useSourceConfigStore((state) => state.addLXScript);
  const [name, setName] = useState("");
  const [author, setAuthor] = useState("");
  const [url, setUrl] = useState("");
  const [code, setCode] = useState("");
  const [result, setResult] = useState<LxScriptCheck | null>(null);
  const [isTesting, setTesting] = useState(false);

  const test = async (): Promise<LxScriptCheck> => {
    let content = code;
    if (url.trim() && !content) {
      try {
        const response = await fetch(`/api/sources/lx?url=${encodeURIComponent(url.trim())}`);
        const data = await response.json();
        if (!data.content) return failed(`没能读到这个网址：${data.message}`);
        content = data.content as string;
        setCode(content);
      } catch (error) {
        return failed(`没连上这个网址：${error instanceof Error ? error.message : String(error)}`);
      }
    }
    const meta = parseLxScriptMeta(content);
    setName((current) => current || meta.name);
    setAuthor((current) => current || meta.author);
    const check = await LXRunner.checkScript(DRAFT_SCRIPT_KEY, content);
    closeLxScriptHost(DRAFT_SCRIPT_KEY);
    return check;
  };

  const save = () => {
    const meta = parseLxScriptMeta(code);
    addLXScript({
      name: name.trim(),
      author: author.trim() || "没有写作者",
      version: meta.version || "1.0.0",
      description: meta.description || (url ? `来自 ${url}` : "自己添加的脚本"),
      scriptUrl: url.trim() || undefined,
      scriptContent: code.trim() || undefined,
      enabled: true,
      supportedActions: ["search", "songUrl", "lyric", "pic"],
    });
    onClose();
  };

  const field = (label: string, value: string, set: (value: string) => void, hint = "") => (
    <label>
      <span className={styles.label}>{label}</span>
      <input
        type="text"
        value={value}
        placeholder={hint}
        onChange={(event) => set(event.target.value)}
        className={sheetStyles.box}
      />
    </label>
  );

  return (
    <form
      aria-label="添加脚本"
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim()) save();
      }}
    >
      {field("脚本网址", url, setUrl, "https:// 开头，.js 结尾")}
      <label>
        <span className={styles.label}>或者直接贴脚本内容</span>
        <textarea
          rows={4}
          value={code}
          spellCheck={false}
          onChange={(event) => setCode(event.target.value)}
          className={`${sheetStyles.box} font-mono`}
        />
      </label>
      <div className={styles.pair}>
        {field("名字", name, setName, "例如 六音")}
        {field("作者（可以不填）", author, setAuthor)}
      </div>
      {result && (
        <p role="status" className={result.success ? undefined : "text-danger"}>
          {result.message}
        </p>
      )}
      <div className={styles.acts}>
        <button type="submit" disabled={!name.trim()} className={sheetStyles.solid}>
          保存并打开
        </button>
        <Word
          disabled={isTesting || !(url.trim() || code.trim())}
          onClick={async () => {
            setTesting(true);
            setResult(null);
            setResult(await test());
            setTesting(false);
          }}
        >
          {isTesting ? "正在试" : "先试一下"}
        </Word>
        <Word onClick={onClose}>先不加</Word>
      </div>
    </form>
  );
}
