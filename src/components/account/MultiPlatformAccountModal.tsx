/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { SideSheet, SongRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import { useUserAccountStore, type PlatformType, type UserProfile } from "@/store/userAccountStore";
import { useAudioStore } from "@/store/audioStore";
import { useQueueStore } from "@/store/queueStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useIntegratedAudioPipeline } from "@/lib/audio/useIntegratedAudioPipeline";
import { accountPlace } from "@/store/actions/accountActions";
import { appendSongsToQueue } from "@/store/actions/playbackActions";
import styles from "./MultiPlatformAccountModal.module.css";

const PLATFORMS: Record<PlatformType, { name: string; short: string; example: string }> = {
  netease: { name: "网易云音乐", short: "网易云", example: "MUSIC_U=xxx; __csrf=xxx" },
  qq: { name: "QQ 音乐", short: "QQ", example: "uin=xxx; qm_keyst=xxx" },
  kugou: { name: "酷狗音乐", short: "酷狗", example: "KuGou=xxx; kg_mid=xxx" },
  kuwo: { name: "酷我音乐", short: "酷我", example: "kw_token=xxx" },
  qishui: { name: "汽水音乐", short: "汽水", example: "session_id=xxx; token=xxx" },
};

const PLATFORM_IDS = Object.keys(PLATFORMS) as PlatformType[];

interface OverviewProps {
  users: Record<PlatformType, UserProfile>;
  counts: Record<PlatformType, number>;
  isLoading: boolean;
  onPick: (platform: PlatformType) => void;
}

/** 五个平台一张总表：谁登录了、有几张歌单 */
function Overview({ users, counts, isLoading, onPick }: OverviewProps) {
  const loggedIn = PLATFORM_IDS.filter((id) => users[id].loggedIn);
  const total = loggedIn.reduce((sum, id) => sum + counts[id], 0);

  const noteOf = (id: PlatformType) => {
    const user = users[id];
    if (user.loggedIn) {
      const lists = counts[id] ? `${counts[id]} 张歌单` : isLoading ? "正在取歌单" : "还没取到歌单";
      return user.nickname ? `已登录，${user.nickname}，${lists}` : `已登录，${lists}`;
    }
    if (id === "qishui") return "还接不上，它没有公开的登录方式";
    if (id === "kugou" || id === "kuwo")
      return user.hasCookie ? "存着 Cookie，没办法核对，也读不到歌单" : "没登录，只能粘贴 Cookie";
    return id === "netease" ? "没登录，扫码就行" : "没登录，粘贴 Cookie";
  };
  const wordOf = (id: PlatformType) => {
    if (users[id].loggedIn) return "看歌单";
    if (id === "qishui") return "为什么";
    return users[id].hasCookie ? "看看" : "登录";
  };

  return (
    <>
      <div className={`${sheetStyles.now} mt-6`}>
        <div>
          <b className={sheetStyles.big}>
            {loggedIn.length > 0 ? `登录了 ${loggedIn.length} 家` : "还没登录"}
          </b>
          <p className="mt-1.5">
            {loggedIn.length === 0
              ? "登录以后，能把自己的歌单搬过来"
              : total > 0
                ? `一共 ${total} 张歌单`
                : isLoading
                  ? "正在取歌单"
                  : "还没取到歌单"}
          </p>
        </div>
      </div>
      <div className="mt-3" role="group" aria-label="音乐平台">
        {PLATFORM_IDS.map((id) => (
          <SongRow
            key={id}
            title={PLATFORMS[id].name}
            note={noteOf(id)}
            lead={<Portrait user={users[id]} fallback={PLATFORMS[id].name[0]} size={50} />}
            meta={wordOf(id)}
            onClick={() => onPick(id)}
          />
        ))}
      </div>
    </>
  );
}

function Portrait({ user, fallback, size }: { user: UserProfile; fallback: string; size: number }) {
  const hasPhoto = user.loggedIn && user.avatarUrl;
  return (
    <span
      className={styles.avatar}
      data-on={user.loggedIn || undefined}
      style={{ "--avatar": `${size}px` } as React.CSSProperties}
    >
      {hasPhoto ? (
        <Image src={user.avatarUrl!} alt="" fill sizes={`${size}px`} className="object-cover" />
      ) : (
        fallback
      )}
    </span>
  );
}

interface MultiPlatformAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MultiPlatformAccountModal: React.FC<MultiPlatformAccountModalProps> = ({
  isOpen,
  onClose,
}) => {
  const place = accountPlace.use();
  const storedPlatform = useUserAccountStore((state) => state.activePlatform);
  const activePlatform = place ?? storedPlatform;
  const setActivePlatform = useUserAccountStore((state) => state.setActivePlatform);
  const neteaseUser = useUserAccountStore((state) => state.neteaseUser);
  const qqUser = useUserAccountStore((state) => state.qqUser);
  const kugouUser = useUserAccountStore((state) => state.kugouUser);
  const kuwoUser = useUserAccountStore((state) => state.kuwoUser);
  const qishuiUser = useUserAccountStore((state) => state.qishuiUser);
  const userPlaylists = useUserAccountStore((state) => state.userPlaylists);
  const isLoadingPlaylists = useUserAccountStore((state) => state.isLoadingPlaylists);
  const playlistsError = useUserAccountStore((state) => state.playlistsError);
  const qrImg = useUserAccountStore((state) => state.qrImg);
  const qrStatus = useUserAccountStore((state) => state.qrStatus);
  const qrCountdown = useUserAccountStore((state) => state.qrCountdown);
  const qrError = useUserAccountStore((state) => state.qrError);
  const isPollingQr = useUserAccountStore((state) => state.isPollingQr);
  const fetchLoginStatus = useUserAccountStore((state) => state.fetchLoginStatus);
  const generateNeteaseQr = useUserAccountStore((state) => state.generateNeteaseQr);
  const checkNeteaseQr = useUserAccountStore((state) => state.checkNeteaseQr);
  const stopQrPolling = useUserAccountStore((state) => state.stopQrPolling);
  const loginWithCookie = useUserAccountStore((state) => state.loginWithCookie);
  const logout = useUserAccountStore((state) => state.logout);
  const fetchUserPlaylists = useUserAccountStore((state) => state.fetchUserPlaylists);
  const fetchPlaylistTracks = useUserAccountStore((state) => state.fetchPlaylistTracks);

  const [cookieInput, setCookieInput] = useState("");
  const [showCookieDrawer, setShowCookieDrawer] = useState(false);
  const [cookieSubmitting, setCookieSubmitting] = useState(false);
  const [cookieError, setCookieError] = useState<string | null>(null);

  const { playTrackWithPipeline } = useIntegratedAudioPipeline();
  const setQueue = useQueueStore((state) => state.setQueue);
  const playQueue = useAudioStore((state) => state.playQueue);
  const importSongs = usePlaylistStore((state) => state.importSongs);

  // 轮询定时器 ref
  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);
  const countdownTimerRef = useRef<NodeJS.Timeout | null>(null);

  // 挂载时刷新登录状态
  useEffect(() => {
    if (isOpen) {
      fetchLoginStatus();
    }
  }, [isOpen, fetchLoginStatus]);

  // 在总表里点了网易云、又还没登录时，才生成二维码并开始轮询
  useEffect(() => {
    if (!isOpen) {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      stopQrPolling();
      // 下次打开先看总表
      accountPlace.set(null);
      return;
    }

    if (place === "netease" && !neteaseUser.loggedIn) {
      generateNeteaseQr();
    }
  }, [isOpen, place, neteaseUser.loggedIn, generateNeteaseQr, stopQrPolling]);

  // 二维码轮询与倒计时
  useEffect(() => {
    if (!isPollingQr || !isOpen || place !== "netease" || neteaseUser.loggedIn) {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      return;
    }

    // 倒计时
    countdownTimerRef.current = setInterval(() => {
      useUserAccountStore.setState((state) => {
        if (state.qrCountdown <= 1) {
          clearInterval(countdownTimerRef.current!);
          clearInterval(pollTimerRef.current!);
          return { qrCountdown: 0, qrStatus: 800, isPollingQr: false };
        }
        return { qrCountdown: state.qrCountdown - 1 };
      });
    }, 1000);

    // 轮询检查扫码状态 (每 2 秒一次)
    pollTimerRef.current = setInterval(async () => {
      const res = await checkNeteaseQr();
      if (res.code === 803) {
        clearInterval(pollTimerRef.current!);
        clearInterval(countdownTimerRef.current!);
      }
    }, 2000);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    };
  }, [isPollingQr, isOpen, place, neteaseUser.loggedIn, checkNeteaseQr]);

  const handleCookieSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cookieInput.trim()) return;

    setCookieSubmitting(true);
    setCookieError(null);

    const problem = await loginWithCookie(activePlatform, cookieInput.trim());
    setCookieSubmitting(false);

    if (!problem) {
      setCookieInput("");
      setShowCookieDrawer(false);
    } else {
      setCookieError(problem);
    }
  };

  const handlePlayEntirePlaylist = async (playlist: any) => {
    const initialSongs = await fetchPlaylistTracks(playlist.id, playlist.source, 0, 100);
    if (initialSongs.length > 0) {
      setQueue(initialSongs);
      playQueue(initialSongs, 0);
      importSongs(initialSongs);
      playTrackWithPipeline(initialSongs[0]);
      onClose();

      // 如果歌单曲目总数大于 100 首，在后台无感分批懒加载后续曲目
      const total = playlist.trackCount || 100;
      if (total > 100) {
        (async () => {
          let currentOffset = 100;
          while (currentOffset < total) {
            await new Promise((resolve) => setTimeout(resolve, 600));
            const nextBatch = await fetchPlaylistTracks(
              playlist.id,
              playlist.source,
              currentOffset,
              100
            );
            if (!nextBatch || nextBatch.length === 0) break;

            // S6 保留 appendSongsToQueue helper（现取 queueStore 最新快照）；
            // S1-5 保留 queueStore 单一权威，禁止反写 audioStore 队列镜像（投影由订阅回填）。
            appendSongsToQueue(nextBatch);
            importSongs(nextBatch);
            currentOffset += nextBatch.length;
          }
        })().catch(() => {});
      }
    }
  };

  const users = {
    netease: neteaseUser,
    qq: qqUser,
    kugou: kugouUser,
    kuwo: kuwoUser,
    qishui: qishuiUser,
  };
  const user = users[activePlatform];
  const platform = PLATFORMS[activePlatform];
  const isNetease = activePlatform === "netease";
  const myPlaylists = userPlaylists.filter((playlist) => playlist.source === activePlatform);
  const counts = Object.fromEntries(
    PLATFORM_IDS.map((id) => [id, userPlaylists.filter(({ source }) => source === id).length])
  ) as Record<PlatformType, number>;
  // 酷狗、酷我的 Cookie 没有公开的办法核对，只能存着用
  const isUnverified = activePlatform === "kugou" || activePlatform === "kuwo";
  // 除了网易云，别的平台只能粘贴 Cookie，直接把输入框摆出来
  const showCookieForm =
    activePlatform !== "qishui" && !user.loggedIn && (showCookieDrawer || !isNetease);

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="账号"
      actions={
        place && (
          <Word autoFocus onClick={() => accountPlace.set(null)}>
            全部平台
          </Word>
        )
      }
      footer={<span className="text-soft">登录信息只存在这台电脑上</span>}
    >
      <div className={`${sheetStyles.body} custom-scrollbar pb-4`}>
        {!place ? (
          <Overview
            users={users}
            counts={counts}
            isLoading={isLoadingPlaylists}
            onPick={(id) => {
              setCookieInput("");
              setCookieError(null);
              setShowCookieDrawer(false);
              setActivePlatform(id);
              accountPlace.set(id);
            }}
          />
        ) : user.loggedIn ? (
          <>
            <div className={`${sheetStyles.now} mt-6`}>
              <Portrait user={user} fallback={user.nickname?.slice(0, 1) || "我"} size={84} />
              <div className="min-w-0">
                <b className={sheetStyles.big}>{user.nickname || "已登录"}</b>
                <div className="mt-1.5">
                  {platform.name}
                  {user.vipLabel ? `，${user.vipLabel}` : ""}
                </div>
                <div className={`${sheetStyles.acts} mt-3`}>
                  <Word disabled={isLoadingPlaylists} onClick={() => fetchUserPlaylists()}>
                    {isLoadingPlaylists ? "正在同步" : "刷新歌单"}
                  </Word>
                  <Word onClick={() => logout(activePlatform)}>退出登录</Word>
                </div>
              </div>
            </div>
            <h3 className={sheetStyles.group}>我的歌单</h3>
            {playlistsError && (
              <p role="alert" className="whitespace-pre-line py-2 text-danger">
                {playlistsError}
              </p>
            )}
            {myPlaylists.length === 0 ? (
              <p className="py-3 text-soft">
                {isLoadingPlaylists ? "正在取歌单。" : "还没取到歌单，点「刷新歌单」再试一次。"}
              </p>
            ) : (
              myPlaylists.map((playlist) => (
                <SongRow
                  key={playlist.id}
                  title={playlist.name}
                  note={`${playlist.trackCount} 首`}
                  cover={playlist.coverImgUrl}
                  meta="播放"
                  onClick={() => handlePlayEntirePlaylist(playlist)}
                />
              ))
            )}
          </>
        ) : (
          <>
            <div className={`${sheetStyles.now} ${styles.login}`}>
              {isNetease && (
                <div className={styles.code}>
                  {qrImg ? (
                    <>
                      <Image
                        src={qrImg}
                        alt="网易云音乐登录二维码"
                        fill
                        className="object-contain p-3.5"
                        unoptimized
                      />
                      {qrStatus === 800 && (
                        <div className={styles.cover}>
                          <b>二维码过期了</b>
                          <Word onClick={() => generateNeteaseQr()}>换一张</Word>
                        </div>
                      )}
                      {qrStatus === 802 && (
                        <div className={styles.cover}>
                          <b>请在手机上点确认</b>
                        </div>
                      )}
                    </>
                  ) : qrError ? (
                    <>
                      <span>{qrError}</span>
                      <Word onClick={() => generateNeteaseQr()}>再试一次</Word>
                    </>
                  ) : (
                    <span>正在生成二维码</span>
                  )}
                </div>
              )}
              <div className={styles.text}>
                <b className={sheetStyles.big}>
                  {isNetease
                    ? "用网易云音乐扫一扫"
                    : activePlatform === "qishui"
                      ? "还接不上"
                      : isUnverified
                        ? "保存 Cookie"
                        : "粘贴 Cookie 登录"}
                </b>
                {isNetease ? (
                  <>
                    <p>
                      {qrStatus === 802
                        ? "扫到了，在手机上点确认就好。"
                        : qrImg && qrStatus !== 800
                          ? `${qrCountdown} 秒内有效`
                          : "在手机上打开网易云音乐，用扫一扫登录。"}
                    </p>
                    {qrImg && (
                      <p>
                        <Word onClick={() => generateNeteaseQr()}>换一张</Word>
                      </p>
                    )}
                  </>
                ) : (
                  <p>
                    {activePlatform === "qishui"
                      ? "汽水音乐没有公开的登录和取歌方式，做不到就不装作能用。"
                      : `在${platform.name}网页版登录后，把 Cookie 粘贴到下面。`}
                  </p>
                )}
              </div>
            </div>

            {isUnverified ? (
              <>
                <h3 className={sheetStyles.group}>
                  {user.hasCookie ? "已经保存了一份" : "能做什么"}
                </h3>
                <p>
                  {platform.short}没有公开的办法核对
                  Cookie，也读不到账号里的歌单，保存后只用来搜歌和取播放链接。
                  要导入歌单，把歌单的分享链接粘贴到「曲库」的「歌单」里。
                </p>
                {user.hasCookie && (
                  <p className="mt-3">
                    <Word onClick={() => logout(activePlatform)}>删掉保存的 Cookie</Word>
                  </p>
                )}
              </>
            ) : (
              activePlatform !== "qishui" && (
                <>
                  <h3 className={sheetStyles.group}>登录后可以</h3>
                  <p>把自己的歌单同步过来，用账号本来的音质播放。</p>
                </>
              )
            )}

            {isNetease && (
              <div className={`${sheetStyles.row} mt-6`}>
                <div className={sheetStyles.text}>
                  <b className={sheetStyles.name}>扫不了码</b>
                  <span className={sheetStyles.note}>粘贴 Cookie 登录</span>
                </div>
                <Word
                  aria-expanded={showCookieDrawer}
                  onClick={() => setShowCookieDrawer(!showCookieDrawer)}
                >
                  {showCookieDrawer ? "收起" : "粘贴"}
                </Word>
              </div>
            )}
            {showCookieForm && (
              <form onSubmit={handleCookieSubmit} className="mt-3">
                <textarea
                  value={cookieInput}
                  onChange={(e) => setCookieInput(e.target.value)}
                  aria-label={`${platform.name} Cookie`}
                  placeholder={`例如 ${platform.example}`}
                  autoComplete="off"
                  spellCheck={false}
                  rows={3}
                  className={styles.cookie}
                />
                {cookieError && (
                  <p role="alert" className="mb-3 text-danger">
                    {cookieError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={cookieSubmitting || !cookieInput.trim()}
                  className={sheetStyles.solid}
                >
                  {cookieSubmitting ? "正在验证" : isUnverified ? "保存" : "登录"}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </SideSheet>
  );
};
