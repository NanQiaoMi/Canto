/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { SideSheet, SongRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import { useUserAccountStore, PlatformType } from "@/store/userAccountStore";
import { useAudioStore } from "@/store/audioStore";
import { useQueueStore } from "@/store/queueStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useIntegratedAudioPipeline } from "@/lib/audio/useIntegratedAudioPipeline";
import { appendSongsToQueue } from "@/store/actions/playbackActions";
import styles from "./MultiPlatformAccountModal.module.css";

const PLATFORMS: Record<PlatformType, { name: string; short: string; example: string }> = {
  netease: { name: "网易云音乐", short: "网易云", example: "MUSIC_U=xxx; __csrf=xxx" },
  qq: { name: "QQ 音乐", short: "QQ", example: "uin=xxx; qm_keyst=xxx" },
  kugou: { name: "酷狗音乐", short: "酷狗", example: "KuGou=xxx; kg_mid=xxx" },
  kuwo: { name: "酷我音乐", short: "酷我", example: "kw_token=xxx" },
  qishui: { name: "汽水音乐", short: "汽水", example: "session_id=xxx; token=xxx" },
};

interface MultiPlatformAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MultiPlatformAccountModal: React.FC<MultiPlatformAccountModalProps> = ({
  isOpen,
  onClose,
}) => {
  const activePlatform = useUserAccountStore((state) => state.activePlatform);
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

  // 当切换到网易云且未登录时，自动生成二维码并开始轮询
  useEffect(() => {
    if (!isOpen) {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      stopQrPolling();
      return;
    }

    if (activePlatform === "netease" && !neteaseUser.loggedIn) {
      generateNeteaseQr();
    }
  }, [isOpen, activePlatform, neteaseUser.loggedIn, generateNeteaseQr, stopQrPolling]);

  // 二维码轮询与倒计时
  useEffect(() => {
    if (!isPollingQr || !isOpen || activePlatform !== "netease" || neteaseUser.loggedIn) {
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
  }, [isPollingQr, isOpen, activePlatform, neteaseUser.loggedIn, checkNeteaseQr]);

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
      footer={<span className="text-soft">登录信息只存在这台电脑上</span>}
    >
      <div className="mt-6 shrink-0">
        <TextTabs
          label="音乐平台"
          value={activePlatform}
          options={(Object.keys(PLATFORMS) as PlatformType[]).map(
            (key) =>
              [
                key,
                users[key].loggedIn ? `${PLATFORMS[key].short}（已登录）` : PLATFORMS[key].short,
              ] as const
          )}
          onChange={setActivePlatform}
        />
      </div>

      <div className={`${sheetStyles.body} custom-scrollbar pb-4`}>
        {user.loggedIn ? (
          <>
            <div className={`${sheetStyles.now} mt-6`}>
              <span className={styles.avatar}>
                {user.avatarUrl ? (
                  <Image src={user.avatarUrl} alt="" fill sizes="84px" className="object-cover" />
                ) : (
                  user.nickname?.slice(0, 1) || "我"
                )}
              </span>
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
