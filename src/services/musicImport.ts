/** 把电脑上的音乐文件一首首存进浏览器：读标签、认重复、配歌词、写进曲库记录 */
import type { MediaTagResult } from "jsmediatags";
import {
  createDuplicateDetector,
  formatDuplicateOriginReason,
  type ImportItemResult,
} from "@/lib/library/importSummary";
import { associateLyricsWithAudioFiles } from "@/services/lyricsService";
import {
  saveMusicFile,
  type StoredMusic,
  type StoredMusicInfo,
} from "@/services/localMusicStorage";
import { readLibraryInfos } from "@/services/pendingRemovals";
import { readAudioDuration } from "@/utils/audioDuration";
import { generateSongId } from "@/utils/songValidation";

export const AUDIO_FORMATS = [
  ".mp3",
  ".wav",
  ".flac",
  ".aac",
  ".ogg",
  ".m4a",
  ".wma",
  ".opus",
] as const;

export const isAudioFile = ({ name }: File): boolean =>
  AUDIO_FORMATS.some((format) => name.toLowerCase().endsWith(format));

interface Tags {
  title: string;
  artist: string;
  album: string;
  cover?: string;
}

/** 文件里没写标签时，按「歌手 - 歌名」拆文件名 */
function tagsFromName(fileName: string): Tags {
  const name = fileName.replace(/\.[^/.]+$/, "").trim();
  const [artist, ...rest] = name.split(/\s*[-–—]\s*/);
  return {
    title: rest.join(" - ").trim() || name,
    artist: rest.length > 0 && artist.trim() ? artist.trim() : "未知艺术家",
    album: "未知专辑",
  };
}

function toDataUrl({ data, format }: { data: ArrayLike<number>; format: string }): string {
  const bytes = Uint8Array.from(data);
  let binary = "";
  // 一次转几万字节；整张封面一起展开会超出函数参数的上限
  for (let i = 0; i < bytes.length; i += 32768) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  }
  return `data:${format};base64,${btoa(binary)}`;
}

async function readTags(file: File): Promise<Tags> {
  const fallback = tagsFromName(file.name);
  let jsmediatags: (typeof import("jsmediatags"))["default"];
  try {
    // S4-1: load on demand so jsmediatags stays out of the initial route chunk.
    ({ default: jsmediatags } = await import("jsmediatags"));
  } catch (error) {
    console.warn("[musicImport] jsmediatags 加载失败，降级文件名解析", error);
    return fallback;
  }
  return new Promise((resolve) => {
    jsmediatags.read(file, {
      onSuccess: ({ tags }: MediaTagResult) =>
        resolve({
          title: tags?.title || fallback.title,
          artist: tags?.artist || fallback.artist,
          album: tags?.album || fallback.album,
          cover: tags?.picture ? toDataUrl(tags.picture) : undefined,
        }),
      onError: () => resolve(fallback),
    });
  });
}

const readBytes = (file: File): Promise<ArrayBuffer> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error("读取文件失败"));
    reader.readAsArrayBuffer(file);
  });

export interface ImportedFile {
  file: File;
  result: ImportItemResult;
  /** 存进去了才有；不带音频本体 */
  music?: StoredMusicInfo;
}

const UNREADABLE = "放不出来，文件可能坏了，或者浏览器不认这种格式";
const UNSAVED = "没存进去，浏览器给的空间可能满了。去「存储」清一清再试";

/** 一首首交出结果。中途停下就停在两首之间，不会留下半首 */
export async function* importMusicFiles(
  files: readonly File[],
  signal: AbortSignal
): AsyncGenerator<ImportedFile> {
  const audioFiles = files.filter(isAudioFile);
  const existing = await readLibraryInfos().catch((error): StoredMusicInfo[] => {
    console.warn("[musicImport] 读取已有本地曲库失败，跳过历史查重", error);
    return [];
  });
  const duplicates = createDuplicateDetector(existing);
  const lyrics = await associateLyricsWithAudioFiles(audioFiles, [...files]).catch((error) => {
    console.warn("[musicImport] 没能配上歌词文件", error);
    return new Map<string, string>();
  });

  for (const file of audioFiles) {
    if (signal.aborted) return;
    const about = { fileName: file.name, fileSize: file.size };
    const failed = (reason: string): ImportedFile => ({
      file,
      result: { ...about, status: "failed", reason },
    });
    if (file.size === 0) {
      yield failed("文件是空的");
      continue;
    }
    const seconds = await readAudioDuration(file).catch(() => null);
    if (seconds === null) {
      yield failed(UNREADABLE);
      continue;
    }
    const duration = Math.round(seconds) || 180;
    const { isDuplicate, origin } = duplicates.check({ ...about, duration });
    if (isDuplicate) {
      const reason = formatDuplicateOriginReason(origin);
      yield { file, result: { ...about, status: "duplicate", reason, duplicateOrigin: origin } };
      continue;
    }
    let music: StoredMusic;
    try {
      const [{ cover, ...tags }, fileData] = await Promise.all([readTags(file), readBytes(file)]);
      music = {
        ...tags,
        ...about,
        id: generateSongId(),
        fileData,
        fileType: file.type || "audio/mpeg",
        duration,
        coverData: cover,
        lyrics: lyrics.get(file.name),
        addedAt: Date.now(),
      };
    } catch (error) {
      console.error("[musicImport] 读不出文件", file.name, error);
      yield failed("读不出这个文件，看看它是不是被别的程序占着");
      continue;
    }
    try {
      await saveMusicFile(music);
    } catch (error) {
      console.error("[musicImport] 没存进去", file.name, error);
      yield failed(UNSAVED);
      continue;
    }
    duplicates.recordImported({ ...about, duration });
    const { fileData: _audio, ...info } = music;
    yield { file, result: { ...about, status: "succeeded" }, music: info };
  }
}
