"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { Waiting } from "@/components/paper/Waiting";
import { Word } from "@/components/paper/SideSheet";
import { WidgetPopover } from "@/components/widgets/WidgetPopover";
import { useAIStore } from "@/store/aiStore";
import { useKnowledgeStore } from "@/store/knowledgeStore";
import { useLyricsCoverStore } from "@/store/lyricsCoverStore";
import { usePanelStore } from "@/store/panelStore";
import { usePlayerStore } from "@/store/playerStore";
import styles from "./Widgets.module.css";

type Tab = "story" | "images";
const TABS = [
  ["story", "故事"],
  ["images", "歌词里的画面"],
] as const;
const MAX_LYRICS = 1200;

/** 没写成时说人话。reason 是 AI 那边回的原话 */
function whyFailed(reason = ""): string {
  if (/failed: 40[13]/.test(reason)) return "AI 不认这个密钥，去 AI 设置里换一个。";
  if (/failed: 429/.test(reason)) return "问得太勤了，等一会儿再试。";
  if (/failed|fetch|network/i.test(reason)) return "没连上 AI，看看网络再试。";
  return "AI 这次没写出能用的，再试一次。";
}

export const MusicBackstory: React.FC = () => {
  const song = usePlayerStore((state) => state.currentSong);
  const backstories = useKnowledgeStore((state) => state.backstories);
  const metaphors = useKnowledgeStore((state) => state.metaphors);
  const isLoading = useKnowledgeStore((state) => state.isLoading);
  const lastReply = useKnowledgeStore((state) => state.lastRawResponse);
  const fetchBackstory = useKnowledgeStore((state) => state.fetchBackstory);
  const fetchMetaphors = useKnowledgeStore((state) => state.fetchMetaphors);
  const loadLyric = useLyricsCoverStore((state) => state.loadLyric);
  const openPanel = usePanelStore((state) => state.openPanel);
  const isEnabled = useAIStore((state) => state.isEnabled);
  const hasKey = useAIStore((state) =>
    Boolean(state.configs.find(({ id }) => id === state.activeConfigId)?.apiKey)
  );

  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  const isOpen = anchor !== null;
  const [tab, setTab] = useState<Tab>("story");

  const title = song?.title ?? "";
  const artist = song?.artist ?? "";
  const key = `${artist}-${title}`.toLowerCase();
  const story = backstories[key]?.content;
  const images = metaphors[key] ?? [];
  const hasText = tab === "story" ? Boolean(story) : images.length > 0;

  const lyrics = useMemo(() => {
    if (!song) return "";
    if (song.lyrics && song.lyrics.length > 5) return song.lyrics.slice(0, MAX_LYRICS);
    const lines = loadLyric(song.id)?.lines ?? [];
    return lines
      .map(({ text }) => text)
      .join("\n")
      .slice(0, MAX_LYRICS);
  }, [song, loadLyric]);

  const canAsk = isEnabled && hasKey && (tab === "story" || lyrics.length > 0);
  const ask = useCallback(
    (isAgain = false) => {
      if (tab === "story") void fetchBackstory(title, artist, isAgain);
      else void fetchMetaphors(title, artist, lyrics, isAgain);
    },
    [tab, title, artist, lyrics, fetchBackstory, fetchMetaphors]
  );
  // 写过的直接看，没写过的打开时问一次
  useEffect(() => {
    if (isOpen && title && canAsk) ask();
  }, [isOpen, title, canAsk, ask]);

  if (!song) return null;

  const goToSettings = () => {
    close();
    openPanel("aiSettings");
  };

  let body: React.ReactNode;
  if (isLoading && canAsk) {
    body = <Waiting className={styles.plain}>AI 正在写</Waiting>;
  } else if (hasText) {
    body =
      tab === "story" ? (
        <p className={styles.quote}>{story}</p>
      ) : (
        <ul className={styles.images}>
          {images.map(({ term, meaning }, index) => (
            <li key={index}>
              <b>{term}</b>
              {meaning}
            </li>
          ))}
        </ul>
      );
  } else if (!isEnabled || !hasKey) {
    body = (
      <>
        <p className={styles.quote}>
          {isEnabled ? "还没设置 AI，写不了这首歌的故事" : "AI 现在是关着的"}
        </p>
        <button type="button" className={styles.solid} onClick={goToSettings}>
          {isEnabled ? "去设置 AI" : "去打开 AI"}
        </button>
      </>
    );
  } else if (tab === "images" && !lyrics) {
    body = <p className={styles.plain}>这首歌没有歌词，看不出写了什么。</p>;
  } else {
    body = (
      <>
        <p className={styles.plain}>{whyFailed(lastReply)}</p>
        <div className="mt-3 flex flex-wrap gap-5">
          <Word onClick={() => ask(true)}>再试一次</Word>
          <Word onClick={goToSettings}>看 AI 设置</Word>
        </div>
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        aria-expanded={isOpen}
        className="word-line"
        onClick={(event) => {
          const button = event.currentTarget;
          setAnchor((open) => (open ? null : button));
        }}
      >
        歌曲故事
      </button>

      <WidgetPopover anchor={anchor} label="歌曲故事" width={380} height={380} onClose={close}>
        <div className={styles.head}>
          <h3>歌曲故事</h3>
          <Word onClick={close}>关闭</Word>
        </div>
        <div className="mt-2">
          <TextTabs label="看什么" value={tab} options={TABS} onChange={setTab} />
        </div>
        <div className={`${styles.block} ${styles.story}`} aria-live="polite">
          {body}
        </div>
        {hasText && !isLoading && (
          <div className={`${styles.head} ${styles.foot}`}>
            <span>AI 写的，可能不准</span>
            {canAsk && <Word onClick={() => ask(true)}>换一段</Word>}
          </div>
        )}
      </WidgetPopover>
    </>
  );
};
