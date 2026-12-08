/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  KeyRound,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  LogOut,
  Heart,
  ListMusic,
  ShieldCheck,
  ChevronRight,
  RefreshCw,
  Play,
} from "lucide-react";
import Image from "next/image";
import { Surface, Button } from "@/components/ui/base";
import { useUserAccountStore, PlatformType } from "@/store/userAccountStore";
import { useAudioStore } from "@/store/audioStore";
import { useQueueStore } from "@/store/queueStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useIntegratedAudioPipeline } from "@/lib/audio/useIntegratedAudioPipeline";
import { appendSongsToQueue } from "@/store/actions/playbackActions";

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

    const success = await loginWithCookie(activePlatform, cookieInput.trim());
    setCookieSubmitting(false);

    if (success) {
      setCookieInput("");
      setShowCookieDrawer(false);
    } else {
      setCookieError("Cookie 无效或已过期，请检查后重试");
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

  if (!isOpen) return null;

  const currentPlatformUser =
    activePlatform === "netease"
      ? neteaseUser
      : activePlatform === "qq"
        ? qqUser
        : activePlatform === "kugou"
          ? kugouUser
          : activePlatform === "kuwo"
            ? kuwoUser
            : qishuiUser;

  const platformMeta: Record<
    PlatformType,
    { name: string; activeCard: string; accentText: string; activeBar: string }
  > = {
    netease: {
      name: "网易云音乐",
      activeCard: "bg-red-500/15 border-red-400/35 shadow-raise",
      accentText: "text-red-400",
      activeBar: "bg-red-400",
    },
    qq: {
      name: "QQ 音乐",
      activeCard: "bg-emerald-500/15 border-emerald-400/35 shadow-raise",
      accentText: "text-emerald-400",
      activeBar: "bg-emerald-400",
    },
    kugou: {
      name: "酷狗音乐",
      activeCard: "bg-sky-500/15 border-sky-400/35 shadow-raise",
      accentText: "text-sky-400",
      activeBar: "bg-sky-400",
    },
    kuwo: {
      name: "酷我音乐",
      activeCard: "bg-amber-500/15 border-amber-400/35 shadow-raise",
      accentText: "text-amber-400",
      activeBar: "bg-amber-400",
    },
    qishui: {
      name: "汽水音乐",
      activeCard: "bg-teal-500/15 border-teal-400/35 shadow-raise",
      accentText: "text-teal-400",
      activeBar: "bg-teal-400",
    },
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="多平台账号与云端资产"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 md:p-7 select-none font-sans antialiased overflow-hidden"
    >
      {/* 遮罩层 */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/60 cursor-pointer"
        aria-label="点击背景关闭"
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 12 }}
        transition={{ type: "spring", stiffness: 360, damping: 32, mass: 0.8 }}
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 w-full max-w-[760px]"
      >
        <Surface
          level="float"
          className="w-full overflow-hidden flex flex-col max-h-[90vh] text-fg"
        >
          {/* 顶部标题栏 */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-line bg-gradient-to-b from-white/[0.04] to-transparent backdrop-blur-glass shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-title font-semibold text-fg tracking-tight">
                  多平台账号与云端资产
                </h3>
                <span className="px-2 py-0.5 rounded-control text-caption bg-sky-500/12 text-info border border-sky-400/25">
                  云端直连
                </span>
              </div>
              <p className="text-caption text-fg-tertiary mt-0.5">
                网易云扫码登录 · 个人歌单同步 · 无损音质权限
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              aria-label="关闭"
              icon={<X className="w-4 h-4" />}
              className="w-8 h-8 p-0 shrink-0"
            />
          </div>

          {/* 平台切换卡片栏 */}
          <div className="px-6 pt-4 pb-2 shrink-0">
            <div
              role="tablist"
              aria-label="音乐平台"
              className="grid grid-cols-2 sm:grid-cols-5 gap-2"
            >
              {(["netease", "qq", "kugou", "kuwo", "qishui"] as PlatformType[]).map((p) => {
                const meta = platformMeta[p];
                const isSelected = activePlatform === p;
                const isLogged =
                  p === "netease"
                    ? neteaseUser.loggedIn
                    : p === "qq"
                      ? qqUser.loggedIn
                      : p === "kugou"
                        ? kugouUser.loggedIn
                        : p === "kuwo"
                          ? kuwoUser.loggedIn
                          : qishuiUser.loggedIn;

                return (
                  <button
                    key={p}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActivePlatform(p)}
                    className={`relative p-3 rounded-card border text-left backdrop-blur-glass transition-all cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                      isSelected
                        ? `${meta.activeCard} text-fg`
                        : "bg-surface-content border-line text-fg-secondary hover:border-line-strong hover:text-fg shadow-raise"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-body truncate ${
                          isSelected
                            ? `font-semibold ${meta.accentText}`
                            : "font-medium text-fg-secondary"
                        }`}
                      >
                        {meta.name}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          isLogged ? "bg-success" : "bg-white/20"
                        }`}
                      />
                    </div>
                    <div
                      className={`text-caption font-mono mt-1 truncate ${
                        isLogged ? "text-success" : "text-fg-tertiary"
                      }`}
                    >
                      {isLogged ? "已连接" : "未登录"}
                    </div>
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className={`absolute inset-x-3 bottom-0 h-0.5 rounded-full ${meta.activeBar}`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 主体滚动区 */}
          <div className="px-6 py-4 overflow-y-auto space-y-5 flex-1 text-left custom-scrollbar">
            {/* 已登录状态看板 */}
            {currentPlatformUser.loggedIn ? (
              <div className="space-y-5">
                {/* 用户信息卡片 */}
                <Surface
                  level="content"
                  className="relative overflow-hidden p-4 border border-line-strong shadow-raise backdrop-blur-glass flex items-center justify-between gap-4"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white/[0.04] to-transparent"
                  />
                  <div className="relative flex items-center gap-3.5 min-w-0">
                    <div className="relative w-12 h-12 rounded-full overflow-hidden bg-white/[0.08] border border-line-strong shrink-0">
                      {currentPlatformUser.avatarUrl ? (
                        <Image
                          src={currentPlatformUser.avatarUrl}
                          alt="Avatar"
                          fill
                          className="object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-fg font-semibold text-subhead">
                          {currentPlatformUser.nickname?.slice(0, 1) || "U"}
                        </div>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-subhead font-semibold text-fg truncate">
                          {currentPlatformUser.nickname || "已登录用户"}
                        </h4>
                        <span className="px-2 py-0.5 rounded-control text-caption font-medium bg-amber-500/12 text-warning border border-amber-400/25">
                          {currentPlatformUser.vipLabel || "黑胶 SVIP"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-caption text-fg-tertiary font-mono mt-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-success" />
                        <span className={platformMeta[activePlatform].accentText}>
                          {platformMeta[activePlatform].name}
                        </span>
                        <span>· 会话正常保持中</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => fetchUserPlaylists()}
                      aria-label="刷新歌单"
                      title="刷新歌单"
                      icon={
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${isLoadingPlaylists ? "animate-spin" : ""}`}
                        />
                      }
                    />
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => logout(activePlatform)}
                      icon={<LogOut className="w-3.5 h-3.5" />}
                    >
                      退出
                    </Button>
                  </div>
                </Surface>

                {/* 云端歌单预览列表 */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between px-0.5">
                    <div className="flex items-center gap-2">
                      <ListMusic className="w-4 h-4 text-info" />
                      <span className="text-body font-semibold text-fg">已同步云端歌单</span>
                      <span className="px-2 py-0.5 rounded-control text-caption font-mono bg-sky-500/12 text-info border border-sky-400/25">
                        {userPlaylists.length}
                      </span>
                    </div>
                    {isLoadingPlaylists && (
                      <span className="flex items-center gap-1.5 text-caption text-fg-secondary">
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        <span>正在同步歌单...</span>
                      </span>
                    )}
                  </div>

                  {userPlaylists.length === 0 ? (
                    <Surface
                      level="content"
                      className="p-8 border border-line text-center text-body text-fg-tertiary"
                    >
                      暂未拉取到歌单，点击上方刷新按钮重新获取
                    </Surface>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pr-1 custom-scrollbar">
                      {userPlaylists.map((pl) => (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() => handlePlayEntirePlaylist(pl)}
                          className="group text-left p-3 rounded-card bg-surface-content border border-line-strong shadow-raise backdrop-blur-glass hover:shadow-float transition-all flex items-center gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60"
                        >
                          {/* 歌单封面与播放悬浮浮层 */}
                          <div className="relative w-12 h-12 rounded-control overflow-hidden bg-surface-base border border-line shrink-0">
                            {pl.isHeart ? (
                              <div className="w-full h-full bg-rose-500/15 flex items-center justify-center text-rose-400">
                                <Heart className="w-5 h-5 fill-current" />
                              </div>
                            ) : (
                              <>
                                <Image
                                  src={pl.coverImgUrl}
                                  alt={pl.name}
                                  fill
                                  className="object-cover"
                                />
                                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                  <Play className="w-4 h-4 text-fg fill-current ml-0.5" />
                                </div>
                              </>
                            )}
                          </div>

                          {/* 歌单标题与曲目总数 */}
                          <div className="min-w-0 flex-1">
                            <div className="text-body font-medium text-fg truncate">{pl.name}</div>
                            <div className="text-caption text-fg-tertiary font-mono mt-0.5 flex items-center gap-1.5">
                              <span>{pl.trackCount} 首歌曲</span>
                              <span>·</span>
                              <span className="group-hover:text-fg-secondary transition-colors">
                                点击播放
                              </span>
                            </div>
                          </div>

                          {/* 右侧交互指示箭头 */}
                          <ChevronRight className="w-4 h-4 text-fg-tertiary group-hover:text-fg transition-colors shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* 未登录状态：扫码 / Cookie 登录 */
              <div className="space-y-4">
                {activePlatform === "netease" ? (
                  /* 网易云动态扫码视窗 */
                  <Surface
                    level="content"
                    className="flex flex-col items-center justify-center p-6 border border-line-strong shadow-raise backdrop-blur-glass text-center space-y-4"
                  >
                    <div className="relative p-3 rounded-card bg-white">
                      {qrImg ? (
                        <div className="relative w-44 h-44">
                          <Image
                            src={qrImg}
                            alt="NetEase QR Code"
                            fill
                            className="object-contain"
                            unoptimized
                          />
                          {/* 过期遮罩 */}
                          {qrStatus === 800 && (
                            <div className="absolute inset-0 bg-black/85 rounded-control flex flex-col items-center justify-center text-fg gap-2 p-2">
                              <AlertCircle className="w-6 h-6 text-warning" />
                              <span className="text-caption font-medium">二维码已失效</span>
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => generateNeteaseQr()}
                              >
                                点击刷新
                              </Button>
                            </div>
                          )}
                          {/* 待确认遮罩 */}
                          {qrStatus === 802 && (
                            <div className="absolute inset-0 bg-surface-base/90 rounded-control flex flex-col items-center justify-center text-fg gap-2 p-2">
                              <CheckCircle2 className="w-7 h-7 text-success" />
                              <span className="text-body font-semibold">请在手机上点击确认</span>
                            </div>
                          )}
                        </div>
                      ) : qrError ? (
                        <div className="w-44 h-44 flex flex-col items-center justify-center p-3 text-center gap-2">
                          <AlertCircle className="w-6 h-6 text-danger" />
                          <span className="text-caption text-zinc-700 font-medium">{qrError}</span>
                          <Button variant="primary" size="sm" onClick={() => generateNeteaseQr()}>
                            点击重试
                          </Button>
                        </div>
                      ) : (
                        <div className="w-44 h-44 flex flex-col items-center justify-center gap-2">
                          <RefreshCw className="w-6 h-6 text-black/40 animate-spin" />
                          <span className="text-caption text-black/50 font-mono">
                            正在生成二维码...
                          </span>
                        </div>
                      )}
                    </div>

                    <div>
                      <h4 className="text-subhead font-semibold text-fg">
                        使用网易云音乐 App 扫一扫
                      </h4>
                      <p className="text-caption text-fg-secondary mt-1">
                        {qrStatus === 802
                          ? "扫描成功，请在手机端授权登录"
                          : `二维码有效期剩余 ${qrCountdown} 秒 · 支持 VIP 高清母带权限`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => generateNeteaseQr()}
                        icon={<RotateCcw className="w-3.5 h-3.5" />}
                      >
                        刷新二维码
                      </Button>
                      <span className="text-fg-tertiary">|</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowCookieDrawer(!showCookieDrawer)}
                        icon={<KeyRound className="w-3.5 h-3.5" />}
                      >
                        Cookie 快捷导入
                      </Button>
                    </div>
                  </Surface>
                ) : (
                  /* 其他平台 (QQ/酷狗/酷我/汽水) Cookie 导入提示 */
                  <Surface
                    level="content"
                    className="p-8 border border-line-strong shadow-raise backdrop-blur-glass text-center space-y-4"
                  >
                    <div>
                      <h4
                        className={`text-subhead font-semibold ${platformMeta[activePlatform].accentText}`}
                      >
                        {platformMeta[activePlatform].name} 凭证导入
                      </h4>
                      <p className="text-body text-fg-secondary mt-1 max-w-md mx-auto">
                        粘贴 {platformMeta[activePlatform].name} 网页端 Cookie
                        即可同步个人歌单与无损音质解析
                      </p>
                    </div>
                    <Button
                      variant="primary"
                      onClick={() => setShowCookieDrawer(true)}
                      icon={<KeyRound className="w-3.5 h-3.5" />}
                    >
                      输入 Cookie 凭证
                    </Button>
                  </Surface>
                )}

                {/* Cookie 抽屉表单 */}
                <AnimatePresence>
                  {showCookieDrawer && (
                    <motion.form
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      onSubmit={handleCookieSubmit}
                      className="p-5 rounded-card bg-surface-content border border-line space-y-3 overflow-hidden"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-caption font-semibold text-fg-secondary">
                          粘贴 {platformMeta[activePlatform].name} Cookie
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setShowCookieDrawer(false)}
                        >
                          收起
                        </Button>
                      </div>
                      <textarea
                        value={cookieInput}
                        onChange={(e) => setCookieInput(e.target.value)}
                        placeholder={
                          activePlatform === "netease"
                            ? "MUSIC_U=xxx; __csrf=xxx..."
                            : activePlatform === "qq"
                              ? "uin=xxx; qm_keyst=xxx..."
                              : activePlatform === "kugou"
                                ? "KuGou=xxx; kg_mid=xxx..."
                                : activePlatform === "kuwo"
                                  ? "kw_token=xxx; Hm_lvt_xxx..."
                                  : "session_id=xxx; token=xxx..."
                        }
                        rows={3}
                        className="w-full p-3 rounded-control bg-surface-base border border-line text-caption text-fg font-mono placeholder:text-fg-tertiary focus:outline-none focus:border-emphasis/60 transition-colors"
                      />
                      {cookieError && (
                        <p className="text-caption text-danger font-medium">{cookieError}</p>
                      )}
                      <Button
                        type="submit"
                        variant="primary"
                        disabled={cookieSubmitting || !cookieInput.trim()}
                        className="w-full"
                      >
                        {cookieSubmitting ? "正在验证..." : "确认登录并同步"}
                      </Button>
                    </motion.form>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* 底部关闭栏 */}
          <div className="px-6 py-4 border-t border-line backdrop-blur-glass flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-2 text-caption text-fg-tertiary">
              <ShieldCheck className="w-4 h-4 text-success shrink-0" />
              <span>安全提示：凭据仅保存在本地沙盒，绝不上报第三方</span>
            </div>
            <Button variant="secondary" onClick={onClose}>
              关闭
            </Button>
          </div>
        </Surface>
      </motion.div>
    </div>
  );
};
