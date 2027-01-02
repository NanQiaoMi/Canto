"use client";

import React, { useId, useRef, useState } from "react";
import { saveBlob } from "@/components/audio/AudioTool";
import { SideSheet, SongRow, Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { hasCover } from "@/hooks/useMissingCovers";
import { useGradualCount } from "@/hooks/useGradualCount";
import { useSlow } from "@/hooks/useSlow";
import { keepCover, readCoverFile } from "@/lib/image/coverFile";
import { fileNameFor } from "@/lib/library/playlistExport";
import { isValidLRCFormat } from "@/services/lyricsService";
import { getStoredMusic } from "@/services/localMusicStorage";
import { multiSourceResolver } from "@/services/MultiSourceResolver";
import { editSongs, type SongEdit } from "@/store/actions/songEditActions";
import { generateLRC } from "@/store/lyricsCover/helpers";
import { useLyricsCoverStore } from "@/store/lyricsCoverStore";
import type { Song } from "@/types/song";
import { readAudioDuration } from "@/utils/audioDuration";
import { createPlaceholderCover, isPlaceholderCover } from "@/utils/placeholderCover";
import { formatDuration } from "@/utils/songValidation";
import styles from "./SongEditSheet.module.css";

const MAX_LENGTH = 200;
/** 导入时没读到的写法，当成没填 */
const NOT_KNOWN = new Set(["未知歌手", "未知艺术家", "未知专辑"]);
const known = (text?: string) => (text && !NOT_KNOWN.has(text) ? text : "");
const isRealCover = (cover?: string) => hasCover(cover) && !isPlaceholderCover(cover);

interface FieldProps {
  label: string;
  value: string;
  big?: boolean;
  placeholder?: string;
  error?: string;
  onChange: (value: string) => void;
}

function Field({ label, value, big, placeholder, error, onChange }: FieldProps) {
  const errorId = useId();
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <input
        type="text"
        value={value}
        maxLength={MAX_LENGTH}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        data-big={big || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {error && (
        <span id={errorId} role="alert" className={styles.error}>
          {error}
        </span>
      )}
    </label>
  );
}

interface FrameProps {
  title: string;
  isOpen: boolean;
  onClose: () => void;
  /** 改过、还没存 */
  isDirty: boolean;
  /** 存好返回 true；填得不对返回 false，留在这里 */
  onSave: () => boolean;
  saveLabel: string;
  info: React.ReactNode;
  children: React.ReactNode;
}

/** 两种改法共用的外框：没存就要关的时候先问一句 */
function EditFrame({
  title,
  isOpen,
  onClose,
  isDirty,
  onSave,
  saveLabel,
  info,
  children,
}: FrameProps) {
  const formId = useId();
  const [isAsking, setAsking] = useState(false);
  const leave = () => {
    if (isDirty && !isAsking) setAsking(true);
    else if (isAsking) setAsking(false);
    else onClose();
  };
  const save = () => {
    setAsking(false);
    if (onSave()) onClose();
  };
  return (
    <div data-library-layer={isOpen ? "" : undefined}>
      <SideSheet
        isOpen={isOpen}
        onClose={leave}
        title={title}
        width={640}
        footer={
          isAsking ? (
            <div role="alertdialog" aria-label="改的还没存" className={styles.ask}>
              <b>改的还没存</b>
              <button type="button" autoFocus onClick={save} className={sheetStyles.solid}>
                存好再关
              </button>
              <Word onClick={onClose}>不要了</Word>
              <Word onClick={() => setAsking(false)}>接着改</Word>
            </div>
          ) : (
            <>
              <span role="status" className="flex-1 basis-40 text-soft">
                {info}
              </span>
              <button type="submit" form={formId} disabled={!isDirty} className={sheetStyles.solid}>
                {saveLabel}
              </button>
            </>
          )
        }
      >
        <form
          id={formId}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (isDirty) save();
          }}
          className={styles.form}
        >
          {children}
        </form>
      </SideSheet>
    </div>
  );
}

/**
 * 收掉的「歌词和封面」面板把东西存在另一处，播放时没用上。
 * 这首在那里存过、自己又还缺着的，拿出来问要不要用。
 */
function useLeftOver(song: Song): { lyrics?: string; cover?: string } {
  const lyric = useLyricsCoverStore((state) =>
    state.lyrics.find(({ songId }) => songId === song.id)
  );
  const cover = useLyricsCoverStore((state) =>
    state.covers.find(({ songId }) => songId === song.id)
  );
  return {
    lyrics: lyric?.lines.length && !song.lyrics ? generateLRC(lyric).trim() : undefined,
    cover: isRealCover(song.cover) ? undefined : cover?.imageData,
  };
}

/** 框里的歌手也写成「、」；没动过就不写回去，文件里的原样还在 */
const artistNow = (song: Song) => known(formatArtist(song.artist));

interface EditProps {
  isOpen: boolean;
  onClose: () => void;
}

function OneSong({ song, isOpen, onClose }: EditProps & { song: Song }) {
  const [title, setTitle] = useState(song.title);
  const [artist, setArtist] = useState(artistNow(song));
  const [album, setAlbum] = useState(known(song.album));
  const [lyrics, setLyrics] = useState(song.lyrics ?? "");
  const [cover, setCover] = useState(song.cover);
  const [duration, setDuration] = useState(song.duration);
  const [errors, setErrors] = useState<{ title?: string; lyrics?: string }>({});
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<"cover" | "duration" | null>(null);
  const isSlow = useSlow(busy !== null);
  const imageRef = useRef<HTMLInputElement>(null);
  const lyricsRef = useRef<HTMLInputElement>(null);

  const leftOver = useLeftOver(song);
  const canUseLyrics = leftOver.lyrics && !lyrics.trim();
  const canUseCover = leftOver.cover && !isRealCover(cover);

  const isStored = song.audioUrl?.startsWith("stored://");
  const isDirty =
    title !== song.title ||
    artist !== artistNow(song) ||
    album !== known(song.album) ||
    lyrics !== (song.lyrics ?? "") ||
    cover !== song.cover ||
    duration !== song.duration;

  const chooseImage = async (file?: File) => {
    if (!file) return;
    setBusy("cover");
    try {
      setCover(await readCoverFile(file));
      setNote(null);
    } catch (error) {
      setNote(error instanceof Error ? error.message : "这张图片打不开，换一张试试");
    }
    setBusy(null);
  };
  const findCover = async () => {
    setBusy("cover");
    setNote(null);
    const url = await multiSourceResolver
      .fetchOnlineCover({ title: title.trim(), artist: artist.trim(), source: song.source })
      .catch(() => null);
    if (url) setCover(await keepCover(url));
    else setNote("网上没找到这首歌的封面。看看歌名和歌手对不对，或者自己选一张图");
    setBusy(null);
  };
  const measure = async () => {
    setBusy("duration");
    try {
      const record = await getStoredMusic(song.id);
      if (!record) throw new Error();
      const file = new File([record.fileData], record.fileName, { type: record.fileType });
      setDuration(Math.round(await readAudioDuration(file)));
      setNote(null);
    } catch {
      setNote("量不出来，文件多半坏了。从曲库拿掉，再导入一遍好的");
    }
    setBusy(null);
  };
  const chooseLyrics = async (file?: File) => {
    if (!file) return;
    const text = await file.text().catch(() => "");
    if (isValidLRCFormat(text)) {
      setLyrics(text);
      setErrors((current) => ({ ...current, lyrics: undefined }));
    } else {
      setErrors((current) => ({ ...current, lyrics: "这个文件不是带时间的歌词，换一个试试" }));
    }
  };

  const save = () => {
    const isNewLyrics = lyrics !== (song.lyrics ?? "");
    const wrong = {
      title: title.trim() ? undefined : "歌名要填，不然搜不到",
      lyrics:
        isNewLyrics && lyrics.trim() && !isValidLRCFormat(lyrics)
          ? "每行前面要有时间，例如 [00:01.00]第一句歌词"
          : undefined,
    };
    setErrors(wrong);
    if (wrong.title || wrong.lyrics) return false;
    const edit: SongEdit = { title: title.trim(), cover, duration };
    // 没动过的「未知」保持原样
    if (artist !== artistNow(song)) edit.artist = artist.trim();
    if (album !== known(song.album)) edit.album = album.trim();
    if (isNewLyrics) edit.lyrics = lyrics.trim();
    editSongs([song], () => edit);
    return true;
  };

  const facts = [
    duration > 0 ? formatDuration(duration) : "不知道多长",
    song.format?.toUpperCase(),
    song.fileSize && `${(song.fileSize / 1024 / 1024).toFixed(1)} MB`,
  ].filter(Boolean);
  const lines = lyrics.split("\n").filter((line) => line.trim()).length;

  return (
    <EditFrame
      title="改信息"
      isOpen={isOpen}
      onClose={onClose}
      isDirty={isDirty}
      onSave={save}
      saveLabel="保存"
      info={facts.join("，")}
    >
      <div className={styles.card}>
        <div className={styles.picture}>
          <CoverImage
            src={cover || createPlaceholderCover(title, artist)}
            alt="现在的封面"
            fill
            size="lg"
            sizes="200px"
            className="object-cover"
          />
        </div>
        <div className={styles.words}>
          <input
            ref={imageRef}
            type="file"
            accept="image/*"
            aria-label="封面图片"
            className="hidden"
            onChange={(event) => {
              void chooseImage(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <Word disabled={busy !== null} onClick={() => imageRef.current?.click()}>
            选一张图
          </Word>
          <Word disabled={busy !== null || !title.trim()} onClick={() => void findCover()}>
            {busy === "cover" && isSlow ? "正在找" : "上网找一张"}
          </Word>
          {isRealCover(cover) && (
            <Word
              disabled={busy !== null}
              onClick={() => setCover(createPlaceholderCover(title, artist))}
            >
              不要封面
            </Word>
          )}
        </div>
        <div className={styles.fields}>
          <Field
            label="歌名"
            big
            value={title}
            error={errors.title}
            onChange={(value) => {
              setTitle(value);
              setErrors((current) => ({ ...current, title: undefined }));
            }}
          />
          <Word
            className={styles.swap}
            disabled={!title.trim() && !artist.trim()}
            onClick={() => {
              setTitle(artist);
              setArtist(title);
            }}
          >
            歌名歌手对调
          </Word>
          <Field label="歌手" value={artist} placeholder="还没填" onChange={setArtist} />
          <Field label="专辑" value={album} placeholder="还没填" onChange={setAlbum} />
        </div>
      </div>
      {note && (
        <p role="status" className={`${sheetStyles.notice} mt-4`}>
          {note}
        </p>
      )}
      {isStored && !(duration > 0) && (
        <p className={`${sheetStyles.notice} mt-4`}>
          不知道这首有多长。
          <Word disabled={busy !== null} onClick={() => void measure()}>
            量一下
          </Word>
        </p>
      )}
      {(canUseLyrics || canUseCover) && (
        <p className={`${sheetStyles.notice} mt-4`}>
          以前给这首存过
          {[canUseLyrics && "歌词", canUseCover && "封面"].filter(Boolean).join("和")}
          ，一直没用上。
          <Word
            onClick={() => {
              if (canUseLyrics) setLyrics(leftOver.lyrics!);
              // 那边存的是原图，缩到曲库用的大小
              if (canUseCover) void keepCover(leftOver.cover!).then(setCover);
            }}
          >
            现在用上
          </Word>
        </p>
      )}
      <div className={styles.lyricsHead}>
        <h3>歌词</h3>
        <span className="text-soft">{lines > 0 ? `${lines} 行` : "还没有"}</span>
        <input
          ref={lyricsRef}
          type="file"
          accept=".lrc,.txt"
          aria-label="歌词文件"
          className="hidden"
          onChange={(event) => {
            void chooseLyrics(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <Word onClick={() => lyricsRef.current?.click()}>选歌词文件</Word>
        {lines > 0 && (
          <Word
            onClick={() =>
              saveBlob(
                new Blob([lyrics], { type: "text/plain;charset=utf-8" }),
                `${fileNameFor(title, "歌词")}.lrc`
              )
            }
          >
            存成歌词文件
          </Word>
        )}
      </div>
      <textarea
        aria-label="歌词"
        aria-invalid={errors.lyrics ? true : undefined}
        value={lyrics}
        spellCheck={false}
        placeholder="[00:01.00]第一句歌词"
        onChange={(event) => {
          setLyrics(event.target.value);
          setErrors((current) => ({ ...current, lyrics: undefined }));
        }}
        className={`${sheetStyles.box} ${styles.lyrics} custom-scrollbar`}
      />
      {errors.lyrics && (
        <p role="alert" className={styles.error}>
          {errors.lyrics}
        </p>
      )}
    </EditFrame>
  );
}

/** 几首都一样才有；有一首不同就是 null */
const shared = (songs: Song[], read: (song: Song) => string) => {
  const first = songs[0] ? read(songs[0]) : "";
  return songs.every((song) => read(song) === first) ? first : null;
};

function ManySongs({ songs, isOpen, onClose }: EditProps & { songs: Song[] }) {
  const [was] = useState(() => ({
    artist: shared(songs, artistNow),
    album: shared(songs, (song) => known(song.album)),
  }));
  const [artist, setArtist] = useState(was.artist ?? "");
  const [album, setAlbum] = useState(was.album ?? "");
  const shown = useGradualCount(songs.length);

  const wanted: SongEdit = {};
  if (artist.trim()) wanted.artist = artist.trim();
  if (album.trim()) wanted.album = album.trim();
  const willChange = (song: Song) =>
    (wanted.artist !== undefined && wanted.artist !== artistNow(song)) ||
    (wanted.album !== undefined && wanted.album !== (song.album ?? ""));
  const count = songs.filter(willChange).length;
  const covers = [...new Set(songs.map(({ cover }) => cover).filter(isRealCover))].slice(0, 4);
  const hint = (value: string | null) => (value === null ? "几首不一样，空着就不改" : "空着就不改");

  return (
    <EditFrame
      title="一起改"
      isOpen={isOpen}
      onClose={onClose}
      isDirty={count > 0}
      onSave={() => editSongs(songs, () => wanted) > 0}
      saveLabel={count > 0 ? `改 ${count} 首` : "改"}
      info={
        count === 0
          ? "上面填好歌手或专辑"
          : count < songs.length && `另外 ${songs.length - count} 首本来就是这样`
      }
    >
      <div className={styles.card} data-many>
        <div className={styles.fan} aria-hidden="true">
          {(covers.length > 0 ? covers : [undefined]).map((cover, index) => (
            <span key={index} style={{ "--at": index } as React.CSSProperties}>
              {cover && (
                <CoverImage
                  src={cover}
                  alt=""
                  fill
                  size="md"
                  sizes="130px"
                  className="object-cover"
                />
              )}
            </span>
          ))}
        </div>
        <p className={styles.count}>
          <b>{songs.length}</b> 首
        </p>
        <div className={styles.fields}>
          <Field
            label="歌手"
            big
            value={artist}
            placeholder={hint(was.artist)}
            onChange={setArtist}
          />
          <Field label="专辑" value={album} placeholder={hint(was.album)} onChange={setAlbum} />
        </div>
      </div>
      <div className={styles.list} aria-label="改了以后">
        {songs.slice(0, shown).map((song) => {
          const next = { ...song, ...wanted };
          return (
            <SongRow
              key={song.id}
              title={song.title}
              cover={song.cover}
              note={`${formatArtist(next.artist)}${known(next.album) && `，《${next.album}》`}`}
              meta={willChange(song) ? "会改" : undefined}
            />
          );
        })}
      </div>
    </EditFrame>
  );
}

interface SongEditSheetProps {
  /** null 是没在改。一首改全部，几首只改歌手和专辑 */
  songs: Song[] | null;
  onClose: () => void;
}

/** 改歌曲信息。每次打开都从歌现在的样子开始，关上时内容留到滑走为止 */
export function SongEditSheet({ songs, onClose }: SongEditSheetProps) {
  const [visit, setVisit] = useState<{ round: number; isOpen: boolean; songs: Song[] }>({
    round: 0,
    isOpen: false,
    songs: [],
  });
  const isOpen = songs !== null && songs.length > 0;
  if (isOpen !== visit.isOpen) {
    setVisit(isOpen ? { round: visit.round + 1, isOpen, songs } : { ...visit, isOpen: false });
  }
  if (visit.songs.length === 0) return null;
  const props = { isOpen: visit.isOpen, onClose };
  return visit.songs.length === 1 ? (
    <OneSong key={visit.round} song={visit.songs[0]} {...props} />
  ) : (
    <ManySongs key={visit.round} songs={visit.songs} {...props} />
  );
}
