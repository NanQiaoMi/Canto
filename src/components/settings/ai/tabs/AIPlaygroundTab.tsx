"use client";

import React, { useRef, useState } from "react";
import { Word, sheetStyles } from "@/components/paper/SideSheet";
import { noteChatKeyOutcome, type AIConfig } from "@/store/aiStore";

const SAMPLES = [
  ["讲讲结构", "请简要分析皇后乐队《Bohemian Rhapsody》的结构转折与情绪高潮设计。"],
  ["雨夜爵士", "推荐 3 首适合下雨天深夜聆听的 Chill Jazz / 慢摇爵士曲目并说明理由。"],
  ["讲讲混音", "从现代混音与立体声像的角度，简要评价一首好听的 Vaporwave（蒸汽波）音乐特点。"],
  ["讲讲歌词", "用简练而富有诗意的三句话，解读歌词'原谅我这一生不羁放纵爱自由'的艺术意境。"],
] as const;

interface Outcome {
  isOk: boolean;
  text: string;
  /** 对方说的原话 */
  detail?: string;
}

function explainFailure(status: number, model: string): string {
  if (status === 401) return "密钥不对，或者没有权限用这个模型。";
  if (status === 404) return `没有「${model}」这个模型，或者接口地址不对。`;
  if (status === 429) return "问得太频繁，或者账户余额不够。";
  if (status === 504 || status === 408)
    return "等太久没有回应。可以把「最长回答」调小，或换个模型。";
  return "没有问成。检查一下接口地址、密钥和模型。";
}

/** 用这一家随便问一句，看看通不通、多久回来 */
export const AIPlaygroundTab: React.FC<{ config: AIConfig }> = ({ config }) => {
  const [question, setQuestion] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [answer, setAnswer] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const ask = async (prompt: string) => {
    const text = prompt.trim();
    if (!text || isLoading) return;
    if (!config.apiKey || !config.baseUrl) {
      setOutcome({
        isOk: false,
        text: config.apiKey ? "先在「连接」里填接口地址。" : "先在「连接」里填密钥。",
      });
      return;
    }

    setIsLoading(true);
    setAnswer("");
    setOutcome(null);
    const controller = new AbortController();
    abortRef.current = controller;
    // 计时点在异步请求处理内，不在渲染期；编译器规则无法区分
    const startedAt = performance.now();
    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseUrl: config.baseUrl,
          apiKey: config.apiKey,
          model: config.model || "deepseek-chat",
          messages: [
            ...(config.systemPrompt ? [{ role: "system", content: config.systemPrompt }] : []),
            { role: "user", content: text },
          ],
          temperature: config.temperature ?? 0.7,
          max_tokens: config.maxTokens ?? 1024,
        }),
        signal: controller.signal,
      });
      // 我们的 key 被上游拒、服务端密钥顶上时，标记到配置上
      noteChatKeyOutcome(config.id, response);
      const data = await response.json().catch(() => ({}));
      const seconds = ((performance.now() - startedAt) / 1000).toFixed(1);
      if (!response.ok) {
        setOutcome({
          isOk: false,
          text: explainFailure(response.status, config.model),
          detail: `${response.status} ${data?.error?.message || response.statusText}`,
        });
        return;
      }
      setAnswer(
        data?.choices?.[0]?.message?.content || data?.output?.text || JSON.stringify(data, null, 2)
      );
      const tokens = data?.usage?.total_tokens;
      setOutcome({
        isOk: true,
        text: `${seconds} 秒回来${tokens ? `，用了 ${tokens} 个 token` : ""}`,
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      setOutcome({
        isOk: false,
        text: "没有连上。检查一下网络；用本机模型的话，看看它开着没有。",
        detail: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(answer);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 1800);
    } catch {
      setIsCopied(false);
    }
  };

  return (
    <div className="pt-4">
      <div className={sheetStyles.acts}>
        {SAMPLES.map(([name, prompt]) => (
          <Word
            key={name}
            disabled={isLoading}
            onClick={() => {
              setQuestion(prompt);
              void ask(prompt);
            }}
          >
            {name}
          </Word>
        ))}
      </div>
      <form
        className="mt-4 flex items-end gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void ask(question);
        }}
      >
        <input
          aria-label="随便问一句"
          placeholder="随便问一句"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          className={sheetStyles.field}
        />
        {isLoading ? (
          <Word onClick={() => abortRef.current?.abort()}>停下</Word>
        ) : (
          <button type="submit" disabled={!question.trim()} className={sheetStyles.word}>
            问
          </button>
        )}
      </form>
      <div role="status" aria-live="polite" className="mt-4">
        {isLoading && <p className="text-soft">正在等它回答……</p>}
        {outcome && (
          <p className={outcome.isOk ? "text-soft" : "text-danger"}>
            {outcome.text}
            {outcome.detail && <span className="block text-body text-soft">{outcome.detail}</span>}
          </p>
        )}
      </div>
      {answer && (
        <>
          <p className="my-4 select-text whitespace-pre-wrap break-words leading-relaxed">
            {answer}
          </p>
          <div className={sheetStyles.acts}>
            <Word onClick={() => void copy()}>{isCopied ? "已复制" : "复制"}</Word>
            <Word
              onClick={() => {
                setAnswer("");
                setOutcome(null);
              }}
            >
              清空
            </Word>
          </div>
        </>
      )}
    </div>
  );
};
