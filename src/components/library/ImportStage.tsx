"use client";

import React, { useRef } from "react";
import { EngravedDisc } from "@/components/audio/ToolStage";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { Word } from "@/components/paper/SideSheet";
import { formatImportSummaryLine, type ImportItemResult } from "@/lib/library/importSummary";
import { useIsTouch } from "@/hooks/useIsTouch";
import { AUDIO_FORMATS } from "@/services/musicImport";
import {
  clearImport,
  importError,
  importRun,
  startImport,
  stopImport,
} from "@/store/actions/importActions";
import { useAudioStore } from "@/store/audioStore";
import { DIRECTORY_INPUT_PROPS } from "./directoryInputProps";
import styles from "./Import.module.css";

function FileNotes({ files }: { files: ImportItemResult[] }) {
  return (
    <ul className={styles.notes}>
      {files.map(({ fileName, reason }, index) => (
        <li key={`${fileName}-${index}`}>
          <b>{fileName}</b>
          <span>{reason}</span>
        </li>
      ))}
    </ul>
  );
}

/** 导入页上面那块：唱片刻到哪里就是导到哪里，导完的结果也写在这里 */
export function ImportStage() {
  const run = importRun.use();
  const error = importError.use();
  const isTouch = useIsTouch();
  const playQueue = useAudioStore((state) => state.playQueue);
  const filesRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);

  const end = run?.end;
  const isRunning = run !== null && !end;
  const choose = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    void startImport(files);
  };

  return (
    <>
      <div className={styles.stage}>
        <div className={styles.about}>
          {isRunning ? (
            <>
              <p className={styles.big}>正在导入</p>
              <p className={styles.line}>
                {run.done} / {run.total} 首{run.last && `，刚存好《${run.last.title}》`}
              </p>
              <div className={styles.words}>
                <Word onClick={stopImport}>停下</Word>
                <span>去别的页面也会接着导</span>
              </div>
            </>
          ) : end ? (
            <div role="status" aria-live="polite" data-testid="import-batch-summary">
              <p className={styles.big}>
                {end.isStopped ? "停下了，" : ""}
                {formatImportSummaryLine(end.summary)}
              </p>
              <div className={styles.words}>
                {end.songs.length > 0 && (
                  <button
                    type="button"
                    className={styles.solid}
                    onClick={() => playQueue(end.songs, 0)}
                  >
                    听听看
                  </button>
                )}
                {end.failed.length > 0 && (
                  <Word onClick={() => void startImport(end.failed)}>没成的再试一次</Word>
                )}
                <Word onClick={() => filesRef.current?.click()}>再选几首</Word>
                <Word onClick={clearImport}>知道了</Word>
              </div>
            </div>
          ) : (
            <>
              <p className={styles.big}>{isTouch ? "选几首歌" : "把歌拖进来"}</p>
              <div className={styles.words}>
                <button
                  type="button"
                  className={styles.solid}
                  onClick={() => filesRef.current?.click()}
                >
                  选文件
                </button>
                <Word onClick={() => folderRef.current?.click()}>选文件夹</Word>
              </div>
              <p className={styles.line}>
                MP3、WAV、FLAC、AAC、OGG、M4A、WMA、OPUS 都行。同名的 LRC 歌词一起选，会自动配上。
              </p>
            </>
          )}
        </div>
        <div className={styles.record} aria-hidden={isRunning ? undefined : true}>
          <EngravedDisc
            percent={run ? (run.done / run.total) * 100 : 0}
            label={isRunning ? "导入进度" : undefined}
          />
          <span className={styles.sleeve}>
            {run?.last && (
              <CoverImage
                key={run.last.id}
                src={run.last.cover}
                alt=""
                fill
                size="md"
                sizes="200px"
                className="object-cover"
              />
            )}
          </span>
        </div>
      </div>
      <input
        ref={filesRef}
        type="file"
        multiple
        aria-label="选音乐文件"
        accept={[...AUDIO_FORMATS, ".lrc", ".txt"].join(",")}
        onChange={choose}
        className="hidden"
      />
      <input
        ref={folderRef}
        type="file"
        {...DIRECTORY_INPUT_PROPS}
        multiple
        aria-label="选音乐文件夹"
        onChange={choose}
        className="hidden"
      />
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {end && end.summary.failedFiles.length > 0 && (
        <section className={styles.result} aria-label="没导入成的">
          <h2>{end.summary.failed} 首没导入成</h2>
          <FileNotes files={end.summary.failedFiles} />
        </section>
      )}
      {end && end.summary.duplicateFiles.length > 0 && (
        <details className={styles.result} open={end.summary.duplicates <= 5}>
          <summary>跳过了 {end.summary.duplicates} 首重复的</summary>
          <FileNotes files={end.summary.duplicateFiles} />
        </details>
      )}
    </>
  );
}
