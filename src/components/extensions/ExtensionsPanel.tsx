"use client";

import Image from "next/image";
import { ProgressLine, SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import { EFFECTS } from "@/lib/visualization/effects";
import { PACK_PARTS, effectImage, packDownload, visualPack } from "@/lib/visualization/visualPack";
import { addVisualPack, openVisuals, removeVisualPack } from "@/store/actions/visualPackActions";
import "@/components/visualization/stageSource";
import styles from "./ExtensionsPanel.module.css";
import { VisualQuality } from "./VisualQuality";

interface ExtensionsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

/** 14 张小样拼成一版：没添加时是灰的，下载到哪张哪张上色；添加后点哪张就去看哪种 */
function ContactSheet({ isAdded }: { isAdded: boolean }) {
  const { images } = packDownload.use();
  return (
    <ul className={styles.prints} aria-label="14 种画面">
      {EFFECTS.map(({ id, name }) => {
        const print = (
          <>
            <Image
              src={effectImage(id)}
              alt=""
              width={128}
              height={80}
              unoptimized
              draggable={false}
              data-inked={isAdded || images.has(id) || undefined}
            />
            <span>{name}</span>
          </>
        );
        return (
          <li key={id}>
            {isAdded ? (
              <button type="button" aria-label={`去看${name}`} onClick={() => openVisuals(id)}>
                {print}
              </button>
            ) : (
              print
            )}
          </li>
        );
      })}
      <li className={styles.count} aria-hidden="true">
        <b>14</b>
        <span>种画面</span>
      </li>
    </ul>
  );
}

export default function ExtensionsPanel({ isOpen, onClose }: ExtensionsPanelProps) {
  const isAdded = visualPack.use();
  const { status, images, hasCode } = packDownload.use();
  const done = images.size + Number(hasCode);
  const isLoading = status === "loading";

  const footer = (
    <>
      <div aria-live="polite" className="w-full">
        {isLoading && (
          <ProgressLine
            label={`正在下载，${PACK_PARTS} 份里好了 ${done} 份`}
            percent={(done / PACK_PARTS) * 100}
          />
        )}
        {status === "failed" && (
          <p className={sheetStyles.notice}>
            没下载完，{PACK_PARTS} 份里好了 {done} 份。请检查网络后接着下，好了的不用重来。
          </p>
        )}
        {isAdded && <p>添加好了。播放页多了「可视化」，画质就在上面调。</p>}
      </div>
      {isAdded ? (
        <>
          <button type="button" className={sheetStyles.solid} onClick={() => openVisuals()}>
            打开看看
          </button>
          <Word onClick={removeVisualPack}>移除</Word>
        </>
      ) : (
        <button
          type="button"
          disabled={isLoading}
          className={sheetStyles.solid}
          onClick={() => void addVisualPack()}
        >
          {isLoading ? "正在添加" : status === "failed" ? "接着下" : "添加"}
        </button>
      )}
    </>
  );

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="拓展" width={640} footer={footer}>
      <p className={sheetStyles.sub}>不是人人都用得上的功能放在这里，添加了才会出现。</p>
      <div className={`${sheetStyles.body} custom-scrollbar`}>
        <section aria-label="可视化">
          <div className={styles.head}>
            <h3 className={sheetStyles.group}>可视化</h3>
            <span className={styles.state}>{isAdded ? "已添加" : "没添加，约 130 KB"}</span>
          </div>
          <p>跟着音乐动的全屏画面，能调样子，也能录下来。</p>
          <ContactSheet isAdded={isAdded} />
          {isAdded && <VisualQuality />}
        </section>
      </div>
    </SideSheet>
  );
}
