"use client";

import React, { useMemo, useState } from "react";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { Word } from "@/components/paper/SideSheet";
import { Waiting } from "@/components/paper/Waiting";
import { useSlow } from "@/hooks/useSlow";
import { shareText, usedText } from "@/lib/disc/storageRings";
import { libraryFacts } from "@/lib/library/libraryFacts";
import type { StorageSubView } from "@/lib/library/hubTabs";
import { openStorage } from "@/store/actions/storageActions";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { useStorageAnalyticsStore, formatStorageBytes } from "@/store/useStorageAnalyticsStore";
import { useUserAccountStore } from "@/store/userAccountStore";
import { isMissingCover } from "@/utils/placeholderCover";
import { hasCover } from "@/hooks/useMissingCovers";
import { SettingLine } from "./SettingLine";
import styles from "./Storage.module.css";
import { StorageDisc } from "./StorageDisc";

interface DataDashboardTabProps {
  onNavigateTab: (tab: "songs" | "cloud" | "lx_search") => void;
  onChangeSubView: (view: StorageSubView) => void;
}

const hasRealCover = (cover: string | undefined) => hasCover(cover) && !isMissingCover(cover);
const listed = (parts: (string | false)[]) => parts.filter(Boolean).join("，");

/** 存储总览：占了多少、是什么、曲库里有些什么。每个数都是数出来的 */
export function DataDashboardTab({ onNavigateTab, onChangeSubView }: DataDashboardTabProps) {
  const songs = usePlaylistStore(selectSongs);
  const details = useStorageAnalyticsStore((state) => state.storageDetails);
  const lastUpdated = useStorageAnalyticsStore((state) => state.lastUpdated);
  const isAnalyzing = useStorageAnalyticsStore((state) => state.isAnalyzing);
  const isSlow = useSlow(isAnalyzing);
  const refresh = useStorageAnalyticsStore((state) => state.refreshAnalytics);
  const accounts = useUserAccountStore((state) =>
    [
      state.neteaseUser?.loggedIn && "网易云",
      state.qqUser?.loggedIn && "QQ 音乐",
      state.kugouUser?.loggedIn && "酷狗",
      state.kuwoUser?.loggedIn && "酷我",
      state.qishuiUser?.loggedIn && "汽水音乐",
    ]
      .filter(Boolean)
      .join("、")
  );
  const [pointed, setPointed] = useState<string | null>(null);

  const facts = useMemo(
    () => libraryFacts(songs, (id) => details.fileBytes.get(id), hasRealCover),
    [songs, details.fileBytes]
  );

  const total = details.totalUsageBytes;
  const known =
    details.localMusicBytes +
    details.offlineAudioBytes +
    details.cacheBytes +
    details.coversBytes +
    details.lyricsBytes +
    details.savedBytes;
  const rest = total - known;
  const parts = [
    {
      id: "music",
      name: "导入的歌",
      bytes: details.localMusicBytes,
      count: details.localMusicCount,
      open: () => onNavigateTab("songs"),
    },
    {
      id: "offline",
      name: "下载的歌",
      bytes: details.offlineAudioBytes,
      count: details.offlineAudioCount,
      open: () => onChangeSubView("downloads"),
    },
    {
      id: "cache",
      name: "听过自动存下的",
      bytes: details.cacheBytes,
      count: details.cacheCount,
      open: () => openStorage("autosaved"),
    },
    { id: "art", name: "封面", bytes: details.coversBytes },
    { id: "lyrics", name: "歌词", bytes: details.lyricsBytes },
    { id: "saved", name: "歌单、记录、设置和备份", bytes: details.savedBytes },
    // 浏览器报的比数得出来的多才有这一行：网上歌的封面、歌词，和删掉后还没收回的空间
    ...(rest > 0 ? [{ id: "rest", name: "其他缓存", bytes: rest }] : []),
  ];
  const [amount, unit] = formatStorageBytes(total).split(" ");

  if (lastUpdated === 0) {
    return isAnalyzing ? (
      <Waiting>正在算占了多少</Waiting>
    ) : (
      <EmptyNote art="record" title="还没算出占了多少" hint="浏览器没让读这些数据。">
        <Word onClick={() => void refresh()}>再算一次</Word>
      </EmptyNote>
    );
  }

  return (
    <div>
      <div className={styles.space}>
        <StorageDisc
          parts={parts}
          amount={amount}
          unit={unit}
          pointed={pointed}
          onPoint={setPointed}
        />
        <div>
          <h2 className={styles.head}>一共占了 {formatStorageBytes(total)}</h2>
          <p className={styles.soft}>
            都存在这个浏览器里
            {details.quotaBytes > 0 &&
              `，最多能用 ${formatStorageBytes(details.quotaBytes)}，${usedText(total, details.quotaBytes)}`}
            。
          </p>
          <ul className={styles.parts}>
            {parts.map(({ id, name, bytes, count, open }) => (
              <li
                key={id}
                data-part={id}
                data-pointed={pointed === id ? "" : undefined}
                onPointerEnter={() => setPointed(id)}
                onPointerLeave={() => setPointed(null)}
              >
                <i aria-hidden="true" />
                {open ? <Word onClick={open}>{name}</Word> : <span>{name}</span>}
                <span className={styles.count}>{count ? `${count} 首` : ""}</span>
                <b>{bytes > 0 ? formatStorageBytes(bytes) : ""}</b>
                <span>{shareText(bytes, total)}</span>
              </li>
            ))}
          </ul>
          <Word disabled={isAnalyzing} onClick={() => void refresh()}>
            {isSlow ? "正在算" : "重新算一遍"}
          </Word>
        </div>
      </div>

      <section className={styles.block}>
        <h2 className={styles.head}>曲库里的 {facts.total} 首</h2>
        {facts.total === 0 ? (
          <p className={styles.soft}>还没有歌。导入自己的音乐，或者去网上搜一首。</p>
        ) : (
          <>
            <SettingLine
              title="从哪里来"
              note={facts.sources.map(([name, count]) => `${name} ${count} 首`).join("，")}
            />
            <SettingLine
              title="音质"
              note={listed([
                facts.lossless > 0 && `无损 ${facts.lossless} 首`,
                facts.lossy > 0 &&
                  `有损 ${facts.lossy} 首${facts.lossyKbps ? `（平均 ${facts.lossyKbps} kbps）` : ""}`,
                facts.unknownQuality > 0 && `${facts.unknownQuality} 首要放的时候才知道`,
              ])}
            />
            <SettingLine
              title="缺的东西"
              note={
                listed([
                  facts.noCover > 0 && `${facts.noCover} 首没有封面`,
                  facts.noLyrics > 0 && `${facts.noLyrics} 首导入的歌没有歌词`,
                ]) || "封面和歌词都齐了"
              }
            />
            <SettingLine
              title="重复的歌"
              note={facts.extraCopies > 0 ? `多出来 ${facts.extraCopies} 份` : "没有重复的"}
            >
              {facts.extraCopies > 0 && (
                <Word onClick={() => onChangeSubView("health")}>去整理</Word>
              )}
            </SettingLine>
          </>
        )}
        <SettingLine title="平台账号" note={accounts ? `登录了${accounts}` : "一个都没登录"}>
          <Word onClick={() => onNavigateTab("cloud")}>去云端</Word>
        </SettingLine>
        <SettingLine title="想找曲库里没有的歌">
          <Word onClick={() => onNavigateTab("lx_search")}>去网上搜歌</Word>
        </SettingLine>
      </section>
    </div>
  );
}
