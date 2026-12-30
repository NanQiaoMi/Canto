"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { EmptyLibrary } from "@/components/library/EmptyLibrary";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { SideSheet, SongRow, Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { VirtualList } from "@/components/shared/Glass/VirtualList";
import { useKnownCovers } from "@/hooks/useMissingCovers";
import { editSong } from "@/store/actions/songEditActions";
import { usePlaylistStore } from "@/store/playlistStore";
import { usePlayerStore } from "@/store/playerStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { useLyricsSearchStore } from "@/store/lyricsSearchStore";
import { formatLyricsForDisplay, isValidLRCFormat } from "@/services/lyricsService";

interface LyricsImportPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LyricsImportPanel: React.FC<LyricsImportPanelProps> = ({ isOpen, onClose }) => {
  const songs = usePlaylistStore(selectSongs);
  const currentSong = usePlayerStore((state) => state.currentSong);
  const importManualLyrics = useLyricsSearchStore((state) => state.importManualLyrics);
  const setCurrentSongId = useLyricsSearchStore((state) => state.setCurrentSongId);
  const [selectedSongId, setSelectedSongId] = useState<string | null>(null);
  const [lyricsContent, setLyricsContent] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedSong = songs.find((song) => song.id === selectedSongId);
  const [isPicking, setIsPicking] = useState(false);
  const filteredSongs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return songs;
    return songs.filter(
      (song) =>
        song.title.toLowerCase().includes(query) || song.artist.toLowerCase().includes(query)
    );
  }, [songs, searchQuery]);
  const listed = useKnownCovers(filteredSongs);

  /* eslint-disable react-hooks/set-state-in-effect -- Opening the importer seeds local editable lyrics from the active song. */
  useEffect(() => {
    if (!isOpen || !currentSong) return;

    setCurrentSongId(currentSong.id);
    setSelectedSongId((previous) => previous || currentSong.id);
    setLyricsContent((previous) => previous || currentSong.lyrics || "");
  }, [currentSong, isOpen, setCurrentSongId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const handleSelectSong = (songId: string) => {
    const song = songs.find((item) => item.id === songId);
    setSelectedSongId(songId);
    setCurrentSongId(songId);
    setLyricsContent(song?.lyrics || "");
    setIsEditing(false);
    setIsPicking(false);
    setMessage(null);
  };

  const saveLyrics = (lyrics: string) => {
    if (!selectedSongId) return;

    const trimmedLyrics = lyrics.trim();
    const song = songs.find((item) => item.id === selectedSongId);
    void editSong(selectedSongId, { lyrics: trimmedLyrics }).then((isSaved) =>
      setMessage(isSaved ? (trimmedLyrics ? "歌词已保存" : "歌词已清空") : null)
    );

    if (trimmedLyrics) {
      importManualLyrics(trimmedLyrics, {
        title: song?.title || currentSong?.title,
        artist: song?.artist || currentSong?.artist,
        album: song?.album || currentSong?.album,
      });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedSongId) return;

    setIsLoading(true);
    try {
      const text = await file.text();
      if (!isValidLRCFormat(text)) {
        setMessage("这个文件不是 LRC 歌词，换一个试试");
        return;
      }

      setLyricsContent(text);
      saveLyrics(text);
      setIsEditing(false);
    } catch {
      setMessage("没能读出这个文件，换一个试试");
    } finally {
      setIsLoading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleSaveLyrics = () => {
    if (!selectedSongId) return;
    if (lyricsContent.trim() && !isValidLRCFormat(lyricsContent)) {
      setMessage("每行前面要有时间，例如 [00:01.00]第一句歌词");
      return;
    }

    saveLyrics(lyricsContent);
    setIsEditing(false);
  };

  const handleClearLyrics = () => {
    if (!selectedSongId) return;
    setLyricsContent("");
    saveLyrics("");
  };

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const showPicker = isPicking || !selectedSong;
  const showEditor = isEditing || !lyricsContent;

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="导入歌词"
      width={640}
      footer={<span className="text-soft">支持 .lrc 和带时间的 .txt 文件</span>}
    >
      {selectedSong && (
        <div className={`${sheetStyles.now} mt-5`}>
          <div className="min-w-0 flex-1">
            <b className={sheetStyles.big}>{selectedSong.title}</b>
            <p className="mt-1">
              {formatArtist(selectedSong.artist)}，{formatTime(selectedSong.duration || 0)}，
              {selectedSong.lyrics ? "有歌词" : "还没有歌词"}
            </p>
            <div className={`${sheetStyles.acts} mt-3`}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".lrc,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
              <Word onClick={() => fileInputRef.current?.click()} disabled={isLoading}>
                {isLoading ? "正在读取" : "选择歌词文件"}
              </Word>
              {selectedSong.lyrics && <Word onClick={handleClearLyrics}>清空歌词</Word>}
              <Word onClick={() => setIsPicking(!isPicking)}>
                {isPicking ? "不换了" : "换一首歌"}
              </Word>
            </div>
          </div>
        </div>
      )}
      {message && (
        <p role="status" className={`${sheetStyles.notice} mt-4`}>
          {message}
        </p>
      )}

      {showPicker ? (
        <>
          <input
            type="search"
            placeholder="按歌名或歌手找"
            aria-label="找歌曲"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={`${sheetStyles.field} mb-3 mt-5 shrink-0`}
          />
          {listed.length === 0 ? (
            <div className="flex-1">
              {songs.length === 0 ? (
                <EmptyLibrary hint="歌词要贴给曲库里的一首歌，先导入几首。" />
              ) : (
                <EmptyNote
                  art="lens"
                  title="没有找到这首歌"
                  hint="换个词试试，歌名和歌手都能找。"
                />
              )}
            </div>
          ) : (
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
                  current={song.id === selectedSongId}
                  meta={song.lyrics ? "有歌词" : undefined}
                  onClick={() => handleSelectSong(song.id)}
                />
              )}
            />
          )}
        </>
      ) : (
        <div className={`${sheetStyles.body} custom-scrollbar pb-4 pt-5`}>
          {showEditor ? (
            <>
              <textarea
                value={lyricsContent}
                onChange={(e) => setLyricsContent(e.target.value)}
                aria-label="歌词内容"
                className={`${sheetStyles.box} min-h-64 flex-1 resize-none`}
                placeholder="[00:01.00]第一句歌词"
              />
              <div className={`${sheetStyles.acts} mt-4 items-center`}>
                <button type="button" onClick={handleSaveLyrics} className={sheetStyles.solid}>
                  保存
                </button>
                <Word
                  onClick={() => {
                    setIsEditing(false);
                    setLyricsContent(selectedSong?.lyrics || "");
                  }}
                >
                  取消
                </Word>
              </div>
            </>
          ) : (
            <>
              <div className={sheetStyles.acts}>
                <Word onClick={() => setIsEditing(true)}>编辑歌词</Word>
              </div>
              <pre className="mt-3 whitespace-pre-wrap font-sans leading-7">
                {formatLyricsForDisplay(lyricsContent)}
              </pre>
            </>
          )}
        </div>
      )}
    </SideSheet>
  );
};
