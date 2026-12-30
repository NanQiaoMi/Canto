"use client";

import React, { useEffect, useMemo, useState } from "react";
import { albumBeside } from "@/lib/library/albumName";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { SideSheet, SongRow, Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { useLyricsSearchStore, LyricSourceState } from "@/store/lyricsSearchStore";
import { getMatchedLyrics } from "@/store/actions/lyricsActions";
import { usePlayerStore } from "@/store/playerStore";
import { LyricSearchResult } from "@/services/lyricsSearchService";
import { usePanelStore } from "@/store/panelStore";
import { useGlassToast } from "@/components/shared/GlassToast";

interface LyricsSearchPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const SOURCE_STATE: Record<LyricSourceState, string> = {
  none: "还没有歌词",
  searching: "正在找歌词",
  matched: "已配好歌词",
  manual: "手动导入",
  failed: "没找到歌词",
};

const TABS = [
  ["search", "搜索"],
  ["favorites", "收藏"],
  ["history", "历史"],
] as const;

export default function LyricsSearchPanel({ isOpen, onClose }: LyricsSearchPanelProps) {
  const [titleInput, setTitleInput] = useState("");
  const [artistInput, setArtistInput] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState("");
  const [activeTab, setActiveTab] = useState<"search" | "favorites" | "history">("search");

  const searchResults = useLyricsSearchStore((state) => state.searchResults);
  const isLoading = useLyricsSearchStore((state) => state.isLoading);
  const error = useLyricsSearchStore((state) => state.error);
  const currentLyrics = useLyricsSearchStore((state) => state.currentLyrics);
  const parsedLyrics = useLyricsSearchStore((state) => state.parsedLyrics);
  const searchHistory = useLyricsSearchStore((state) => state.searchHistory);
  const favoriteLyrics = useLyricsSearchStore((state) => state.favoriteLyrics);
  const lyricSourceState = useLyricsSearchStore((state) => state.lyricSourceState);
  const setCurrentSongId = useLyricsSearchStore((state) => state.setCurrentSongId);
  const searchLyrics = useLyricsSearchStore((state) => state.searchLyrics);
  const selectLyrics = useLyricsSearchStore((state) => state.selectLyrics);
  const clearSearchHistory = useLyricsSearchStore((state) => state.clearSearchHistory);
  const toggleFavoriteLyrics = useLyricsSearchStore((state) => state.toggleFavoriteLyrics);
  const editLyrics = useLyricsSearchStore((state) => state.editLyrics);
  const autoMatchLyrics = useLyricsSearchStore((state) => state.autoMatchLyrics);

  const currentSong = usePlayerStore((state) => state.currentSong);
  const openPanel = usePanelStore((state) => state.openPanel);
  const { showToast } = useGlassToast();
  const sourceState = SOURCE_STATE[lyricSourceState];

  const currentPreview = useMemo(() => {
    if (!currentLyrics) return [];
    return parsedLyrics.slice(0, 4).map((line) => line.text);
  }, [currentLyrics, parsedLyrics]);

  /* eslint-disable react-hooks/set-state-in-effect -- Opening search seeds local query fields from the active song for editing. */
  useEffect(() => {
    if (!isOpen) return;

    setCurrentSongId(currentSong?.id ?? null);
    if (currentSong) {
      setTitleInput(currentSong.title);
      setArtistInput(currentSong.artist ? formatArtist(currentSong.artist) : "");
    }
  }, [currentSong, isOpen, setCurrentSongId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!titleInput.trim()) {
      showToast("先写歌名", "warning");
      return;
    }

    await searchLyrics(titleInput.trim(), artistInput.trim() || undefined);
  };

  const handleAutoMatch = async () => {
    if (!currentSong) {
      showToast("先放一首歌，才知道给哪首找", "warning");
      return;
    }

    await autoMatchLyrics(currentSong.title, currentSong.artist);
    const matched = getMatchedLyrics();
    showToast(
      matched ? "找到歌词了" : "没找到合适的歌词，改改歌名再搜",
      matched ? "success" : "info"
    );
  };

  const handleSelectLyrics = (lyrics: LyricSearchResult) => {
    selectLyrics(lyrics);
    showToast("换成这份歌词了", "success");
  };

  const handleToggleFavorite = (e: React.MouseEvent, lyrics: LyricSearchResult) => {
    e.stopPropagation();
    const wasFavorite = favoriteLyrics.some((item) => item.id === lyrics.id);
    toggleFavoriteLyrics(lyrics);
    showToast(wasFavorite ? "不收藏这份歌词了" : "收藏了这份歌词", "success");
  };

  const handleSaveEdit = () => {
    if (!currentLyrics) return;

    editLyrics(currentLyrics.id, editContent);
    setIsEditing(false);
    showToast("歌词存好了", "success");
  };

  const openManualImport = () => {
    openPanel("lyricsImport");
    onClose();
  };

  const isFavorite = (lyricsId: string) => favoriteLyrics.some((lyrics) => lyrics.id === lyricsId);

  const renderLyrics = (lyrics: LyricSearchResult) => (
    <SongRow
      key={lyrics.id}
      noCover
      title={lyrics.title}
      note={
        formatArtist(lyrics.artist) +
        (albumBeside(lyrics) && `，《${albumBeside(lyrics)}》`) +
        (lyrics.source ? `，来自${lyrics.source}` : "") +
        (lyrics.score ? `，匹配度 ${lyrics.score}` : "")
      }
      current={currentLyrics?.id === lyrics.id}
      onClick={() => handleSelectLyrics(lyrics)}
      meta={
        <Word
          aria-pressed={isFavorite(lyrics.id)}
          onClick={(event) => handleToggleFavorite(event, lyrics)}
        >
          {isFavorite(lyrics.id) ? "已收藏" : "收藏"}
        </Word>
      }
    />
  );

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="找歌词"
      width={640}
      footer={
        <>
          <span className="text-soft">找不到时，可以自己导入 LRC 文件</span>
          <Word onClick={openManualImport}>手动导入</Word>
        </>
      }
    >
      {currentLyrics ? (
        <section aria-label="当前歌词" className={`${sheetStyles.now} mt-5 !items-start`}>
          <div className="min-w-0 flex-1">
            <b className={sheetStyles.big}>{currentLyrics.title}</b>
            <p className="mt-1">
              {formatArtist(currentLyrics.artist)}，{sourceState}，{parsedLyrics.length} 行
            </p>
            {!isEditing &&
              currentPreview.map((line, index) => (
                <p key={index} className={index === 0 ? "mt-3" : ""}>
                  {line}
                </p>
              ))}
            <div className={`${sheetStyles.acts} mt-3`}>
              <Word
                onClick={() => {
                  setEditContent(currentLyrics.lyrics);
                  setIsEditing(true);
                }}
              >
                编辑
              </Word>
              <Word onClick={(event) => handleToggleFavorite(event, currentLyrics)}>
                {isFavorite(currentLyrics.id) ? "已收藏" : "收藏"}
              </Word>
            </div>
          </div>
        </section>
      ) : (
        <p className={sheetStyles.sub}>
          {currentSong
            ? `正在放《${currentSong.title}》，${sourceState}`
            : "先放一首歌，或者直接输入歌名"}
        </p>
      )}

      {isEditing && currentLyrics ? (
        <div className={`${sheetStyles.body} pb-4 pt-5`}>
          <textarea
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            aria-label="编辑歌词"
            className={`${sheetStyles.box} min-h-64 flex-1 resize-none`}
          />
          <div className={`${sheetStyles.acts} mt-4 items-center`}>
            <button type="button" onClick={handleSaveEdit} className={sheetStyles.solid}>
              保存
            </button>
            <Word onClick={() => setIsEditing(false)}>取消</Word>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-5 shrink-0">
            <TextTabs label="找歌词" value={activeTab} options={TABS} onChange={setActiveTab} />
          </div>
          <div className={`${sheetStyles.body} custom-scrollbar pb-4`}>
            {activeTab === "search" && (
              <>
                <form onSubmit={handleSearch} className="pt-5">
                  <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                    <input
                      type="text"
                      value={titleInput}
                      onChange={(e) => setTitleInput(e.target.value)}
                      aria-label="歌名"
                      placeholder="歌名"
                      className={sheetStyles.field}
                    />
                    <input
                      type="text"
                      value={artistInput}
                      onChange={(e) => setArtistInput(e.target.value)}
                      aria-label="歌手"
                      placeholder="歌手，可以不填"
                      className={sheetStyles.field}
                    />
                  </div>
                  <div className={`${sheetStyles.acts} mb-4 mt-5 items-center`}>
                    <button type="submit" disabled={isLoading} className={sheetStyles.solid}>
                      {isLoading ? "正在找" : "找歌词"}
                    </button>
                    <Word onClick={handleAutoMatch} disabled={isLoading || !currentSong}>
                      给正在放的歌自动匹配
                    </Word>
                  </div>
                </form>
                {error && (
                  <p role="alert" className={`${sheetStyles.notice} text-danger`}>
                    {error}
                  </p>
                )}
                {searchResults.map(renderLyrics)}
              </>
            )}

            {activeTab === "favorites" &&
              (favoriteLyrics.length === 0 ? (
                <EmptyNote
                  art="broken"
                  title="还没有收藏的歌词"
                  hint="在搜到的歌词里点「收藏」，就会放到这里。"
                >
                  <Word onClick={() => setActiveTab("search")}>去找歌词</Word>
                </EmptyNote>
              ) : (
                <div className="pt-4">{favoriteLyrics.map(renderLyrics)}</div>
              ))}

            {activeTab === "history" &&
              (searchHistory.length === 0 ? (
                <EmptyNote
                  art="lens"
                  title="还没有找过歌词"
                  hint="找过的歌名会列在这里，点一下就能再找一次。"
                >
                  <Word onClick={() => setActiveTab("search")}>去找歌词</Word>
                </EmptyNote>
              ) : (
                <>
                  <p className={sheetStyles.sub}>
                    点一条再搜一次 <Word onClick={clearSearchHistory}>清空</Word>
                  </p>
                  {searchHistory.map((query) => (
                    <button
                      key={query}
                      type="button"
                      onClick={() => {
                        const [title, artist = ""] = query.split(" - ");
                        setTitleInput(title);
                        setArtistInput(artist);
                        setActiveTab("search");
                      }}
                      className={`${sheetStyles.row} w-full !min-h-[52px] font-bold hover:text-spot`}
                    >
                      {query.replace(/[;；]\s*/g, "、")}
                    </button>
                  ))}
                </>
              ))}
          </div>
        </>
      )}
    </SideSheet>
  );
}
