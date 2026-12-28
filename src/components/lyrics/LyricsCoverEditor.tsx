"use client";

import React, { useMemo, useState } from "react";
import { EngravedDisc } from "@/components/paper/EngravedDisc";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { SideSheet, SongRow, Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { VirtualList } from "@/components/shared/Glass/VirtualList";
import { useKnownCovers } from "@/hooks/useMissingCovers";
import { useLyricsCoverStore } from "@/store/lyricsCoverStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import type { Song } from "@/types/song";

interface LyricsCoverEditorProps {
  isOpen: boolean;
  onClose: () => void;
}

const TABS = [
  ["lyrics", "歌词"],
  ["cover", "封面"],
] as const;

type TabId = (typeof TABS)[number][0];

export const LyricsCoverEditor: React.FC<LyricsCoverEditorProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<TabId>("lyrics");
  const [selectedSong, setSelectedSong] = useState<Song | null>(null);
  const [query, setQuery] = useState("");
  const [lrcText, setLrcText] = useState("");
  const songs = usePlaylistStore(selectSongs);

  const currentLyric = useLyricsCoverStore((state) => state.currentLyric);
  const loadLyric = useLyricsCoverStore((state) => state.loadLyric);
  const importLRC = useLyricsCoverStore((state) => state.importLRC);
  const exportLRC = useLyricsCoverStore((state) => state.exportLRC);
  const loadCover = useLyricsCoverStore((state) => state.loadCover);
  const importCoverImage = useLyricsCoverStore((state) => state.importCoverImage);

  const found = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) return songs;
    return songs.filter((song) => `${song.title} ${song.artist}`.toLowerCase().includes(text));
  }, [songs, query]);
  const listed = useKnownCovers(found);

  const handleSelect = (song: Song) => {
    setSelectedSong(song);
    loadLyric(song.id);
    loadCover(song.id);
  };

  const handleImport = () => {
    if (!selectedSong || !lrcText.trim()) return;
    importLRC(selectedSong.id, lrcText);
    setLrcText("");
  };

  const handleExport = () => {
    if (!selectedSong) return;
    const url = URL.createObjectURL(new Blob([exportLRC(selectedSong.id)], { type: "text/plain" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${selectedSong.title}.lrc`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!selectedSong || !file) return;
    const reader = new FileReader();
    reader.onload = (readerEvent) => {
      const imageData = readerEvent.target?.result as string;
      importCoverImage(selectedSong.id, imageData, file.type.includes("png") ? "png" : "jpg");
    };
    reader.readAsDataURL(file);
  };

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="歌词和封面" width={680}>
      {selectedSong ? (
        <div className={`${sheetStyles.body} custom-scrollbar pb-6`}>
          <div className={`${sheetStyles.now} mt-5`}>
            <div className="min-w-0 flex-1">
              <b className={sheetStyles.big}>{selectedSong.title}</b>
              <p className="mt-1">{formatArtist(selectedSong.artist)}</p>
              <div className={`${sheetStyles.acts} mt-3`}>
                <Word onClick={() => setSelectedSong(null)}>换一首歌</Word>
              </div>
            </div>
          </div>
          <div className="mb-4 mt-5">
            <TextTabs label="要改什么" value={activeTab} options={TABS} onChange={setActiveTab} />
          </div>
          {activeTab === "lyrics" ? (
            <>
              <textarea
                value={lrcText}
                onChange={(event) => setLrcText(event.target.value)}
                aria-label="歌词内容"
                placeholder="[00:01.00]第一句歌词"
                className={`${sheetStyles.box} min-h-52 flex-1 resize-none`}
              />
              <div className={`${sheetStyles.acts} mt-4 items-center`}>
                <button
                  type="button"
                  onClick={handleImport}
                  disabled={!lrcText.trim()}
                  className={sheetStyles.solid}
                >
                  存成这首歌的歌词
                </button>
                {currentLyric && <Word onClick={handleExport}>导出歌词文件</Word>}
              </div>
            </>
          ) : (
            <>
              <EngravedDisc
                id={selectedSong.id}
                cover={selectedSong.cover}
                className="h-52 w-52 flex-none"
              />
              <label className={`${sheetStyles.solid} mt-6 cursor-pointer self-start`}>
                换一张封面
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="sr-only"
                />
              </label>
            </>
          )}
        </div>
      ) : (
        <>
          <p className={sheetStyles.sub}>先选一首歌。</p>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="找歌曲"
            placeholder="按歌名或歌手找"
            className={`${sheetStyles.field} mb-3 mt-4 shrink-0`}
          />
          <VirtualList
            items={listed}
            itemHeight={70}
            getItemKey={(song) => song.id}
            className="custom-scrollbar min-h-0 flex-1 pr-3"
            renderItem={(song) => (
              <SongRow
                title={song.title}
                note={formatArtist(song.artist)}
                cover={song.cover}
                onClick={() => handleSelect(song)}
              />
            )}
          />
        </>
      )}
    </SideSheet>
  );
};
