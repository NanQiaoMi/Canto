/** 导入音乐。离开这一页也接着导，回来还看得到到哪儿了 */
import {
  buildImportBatchSummary,
  formatImportSummaryLine,
  type ImportBatchSummary,
  type ImportItemResult,
} from "@/lib/library/importSummary";
import { createSignal } from "@/lib/state/signal";
import { importMusicFiles, isAudioFile } from "@/services/musicImport";
import { usePlaylistStore } from "@/store/playlistStore";
import type { Song } from "@/types/song";
import { storedMusicToSong } from "@/utils/storedMusicToSong";
import { showToast } from "./uiActions";

export interface ImportRun {
  total: number;
  done: number;
  /** 刚存好的那首，拿它的封面当唱片套 */
  last?: Song;
  /** 导完了才有 */
  end?: {
    summary: ImportBatchSummary;
    songs: Song[];
    /** 没导入成的，可以再试一次 */
    failed: File[];
    isStopped: boolean;
  };
}

export const importRun = createSignal<ImportRun | null>(null);
/** 选的文件里一首歌都没有时说一句 */
export const importError = createSignal<string | null>(null);

let running: AbortController | null = null;
let watchers = 0;

/** 正看着导入页：结果写在页面上，不用再弹一句 */
export function watchImport(): () => void {
  watchers += 1;
  return () => void (watchers -= 1);
}

export const stopImport = (): void => running?.abort();

export function clearImport(): void {
  if (!running) importRun.set(null);
  importError.set(null);
}

const nothingFound = (files: readonly File[]): string => {
  const names = files.slice(0, 3).map(({ name }) => name);
  const more = files.length > 3 ? `等 ${files.length} 个文件` : "";
  return `这里面没有能导入的歌：${names.join("、")}${more}。要导入整个文件夹，点「选文件夹」`;
};

export async function startImport(files: readonly File[]): Promise<void> {
  if (files.length === 0) return;
  if (running) {
    showToast("上一批还没导完，等一下再加", "info");
    return;
  }
  importError.set(null);
  const total = files.filter(isAudioFile).length;
  if (total === 0) {
    importRun.set(null);
    importError.set(nothingFound(files));
    return;
  }

  const controller = new AbortController();
  running = controller;
  importRun.set({ total, done: 0 });
  const results: ImportItemResult[] = [];
  const songs: Song[] = [];
  const failed: File[] = [];
  let last: Song | undefined;
  try {
    for await (const { file, result, music } of importMusicFiles(files, controller.signal)) {
      results.push(result);
      if (result.status === "failed") failed.push(file);
      if (music) songs.push((last = storedMusicToSong(music)));
      importRun.set({ total, done: results.length, last });
    }
  } finally {
    running = null;
  }
  // 整批只更新一次曲库：曲库每变一次都会重读一遍记录，逐首更新会越导越慢
  if (songs.length > 0) usePlaylistStore.getState().importSongs(songs);
  const summary = buildImportBatchSummary(results);
  importRun.set({
    total,
    done: results.length,
    last,
    end: { summary, songs, failed, isStopped: results.length < total },
  });
  if (watchers === 0) {
    showToast(formatImportSummaryLine(summary), summary.failed > 0 ? "warning" : "success");
  }
}
