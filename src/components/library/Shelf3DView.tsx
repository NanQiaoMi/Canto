/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useEffect, useLayoutEffect, useRef, useState, useCallback, useMemo } from "react";
import * as THREE from "three";
import { ChevronLeft, ChevronRight, ListMusic, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/base";
import { getAudioContext } from "@/hooks/useAudioPlayer";
import { useViewportSize } from "@/hooks/useHomeStageLayout";
import { analyserHub } from "@/lib/audio/AnalyserHub";
import { usePlaylistStore, Song } from "@/store/playlistStore";
import { usePlayerStore } from "@/store/playerStore";
import { useAudioStore } from "@/store/audioStore";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { useQueueStore } from "@/store/queueStore";
import { usePlaylistGroupStore } from "@/store/playlistGroupStore";
import { useFavoritesStore } from "@/store/favoritesStore";
import { useUserAccountStore } from "@/store/userAccountStore";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import { useIntegratedAudioPipeline } from "@/lib/audio/useIntegratedAudioPipeline";
import { cancelRaf, requestRaf } from "@/lib/perf/rafScheduler";
import { featureFlags } from "@/lib/perf/featureFlags";
import { visualRuntime, type VisualFrameHandle } from "@/runtime/visualRuntime";
import { toast } from "@/store/actions/uiActions";
import { usePanelStore } from "@/store/panelStore";
import { approachEnvelope, readBandEnergy, stepCriticalSpring } from "./shelf3dMotion";
import {
  BROWSE_OPTIONS,
  buildPlaylistItems,
  buildTrackItems,
  filterShelfItems,
  getBrowseSongs,
  getShelfEmptyText,
  readCustomPlaylists,
  type ShelfBrowseType,
  type ShelfItem,
} from "./shelf3dItems";
import { computeShelfLayout, SHELF_FOV } from "./shelf3dLayout";
import Shelf3DStaticFallback from "./Shelf3DStaticFallback";
import { Shelf3DToolbar } from "./Shelf3DToolbar";
import { Shelf3DTrackPanel } from "./Shelf3DTrackPanel";
import {
  playTactileTick,
  playMechanicalGearTick,
  playCardSelectTick,
  playModeSwitchTick,
} from "@/lib/audio/tactileSound";

export type ShelfDisplayMode = "side" | "stage";

interface Shelf3DViewProps {
  isOpen?: boolean;
  className?: string;
  defaultMode?: ShelfDisplayMode;
  transparentBg?: boolean;
  isDrawerMode?: boolean;
  onClose?: () => void;
}

// 虚拟化渲染卡片窗口大小
const SHELF_MAX_RENDER = 11;
const HALF_WINDOW = Math.floor(SHELF_MAX_RENDER / 2); // 5

/** 选中那张在场景里的实际大小（含放大） */
const FRONT_CARD = { width: 2.43, height: 3.05 };

/** 拖到头时允许拉过去一点，松手弹回 */
const DRAG_OVERSCROLL = 0.35;
/** 触控板连续滚动攒够这么多才走一张；鼠标滚一格约 100 */
const WHEEL_STEP = 60;

function clampIndex(index: number, count: number): number {
  return Math.max(0, Math.min(count - 1, index));
}

async function fetchCloudTracks(cloudId: string): Promise<Song[]> {
  const res = await fetch(`/api/playlist/tracks?id=${encodeURIComponent(cloudId)}&limit=500`);
  const data = res.ok ? await res.json() : null;
  if (!Array.isArray(data?.songs)) throw new Error("云端歌单读取失败");
  return data.songs;
}

// Only successfully loaded covers enter this shared, bounded image cache.
const MAX_COVER_IMAGES = 18;
const MAX_PENDING_COVER_IMAGES = 24;
const PENDING_COVER_TIMEOUT_MS = 15_000;
const FAILED_COVER_RETRY_MS = 60_000;
const coverImageCache = new Map<string, HTMLImageElement>();
interface PendingCoverImageRequest {
  image: HTMLImageElement;
  callbacks: Set<() => void>;
  timeoutId: ReturnType<typeof setTimeout> | null;
}
const pendingCoverImages = new Map<string, PendingCoverImageRequest>();
const failedCoverImages = new Map<string, number>();
const MAX_FAILED_COVER_IMAGES = 32;
const MAX_SCENE_TEXTURES = 16;

function rememberCoverImage(url: string, image: HTMLImageElement) {
  coverImageCache.delete(url);
  coverImageCache.set(url, image);
  while (coverImageCache.size > MAX_COVER_IMAGES) {
    const oldestUrl = coverImageCache.keys().next().value;
    if (oldestUrl === undefined) break;
    coverImageCache.delete(oldestUrl);
  }
}

function rememberFailedCoverImage(url: string) {
  failedCoverImages.delete(url);
  failedCoverImages.set(url, Date.now());
  while (failedCoverImages.size > MAX_FAILED_COVER_IMAGES) {
    const oldestUrl = failedCoverImages.keys().next().value;
    if (oldestUrl === undefined) break;
    failedCoverImages.delete(oldestUrl);
  }
}

function getOrLoadCoverImage(
  url: string | undefined,
  onLoaded: () => void
): HTMLImageElement | null {
  if (!url) return null;
  const cachedImage = coverImageCache.get(url);
  if (cachedImage) {
    if (cachedImage.complete && cachedImage.naturalWidth > 0) {
      coverImageCache.delete(url);
      coverImageCache.set(url, cachedImage);
      return cachedImage;
    }
    coverImageCache.delete(url);
  }

  const failedAt = failedCoverImages.get(url);
  if (failedAt !== undefined) {
    if (Date.now() - failedAt < FAILED_COVER_RETRY_MS) return null;
    failedCoverImages.delete(url);
  }

  const pending = pendingCoverImages.get(url);
  if (pending) {
    pending.callbacks.add(onLoaded);
    return null;
  }
  if (pendingCoverImages.size >= MAX_PENDING_COVER_IMAGES) return null;

  const image = new Image();
  const request: PendingCoverImageRequest = {
    image,
    callbacks: new Set([onLoaded]),
    timeoutId: null,
  };
  pendingCoverImages.set(url, request);
  const releasePendingRequest = () => {
    if (pendingCoverImages.get(url) !== request) return false;
    pendingCoverImages.delete(url);
    if (request.timeoutId !== null) {
      clearTimeout(request.timeoutId);
      request.timeoutId = null;
    }
    image.onload = null;
    image.onerror = null;
    return true;
  };
  request.timeoutId = setTimeout(() => {
    if (!releasePendingRequest()) return;
    request.callbacks.clear();
  }, PENDING_COVER_TIMEOUT_MS);
  image.crossOrigin = "anonymous";
  image.onload = () => {
    if (!releasePendingRequest()) return;
    if (image.naturalWidth > 0 && image.naturalHeight > 0) {
      failedCoverImages.delete(url);
      rememberCoverImage(url, image);
      request.callbacks.forEach((callback) => callback());
      request.callbacks.clear();
      return;
    }
    rememberFailedCoverImage(url);
    request.callbacks.clear();
  };
  image.onerror = () => {
    if (!releasePendingRequest()) return;
    rememberFailedCoverImage(url);
    request.callbacks.clear();
  };
  image.src = url;
  return null;
}

// 获取或创建持久化卡片 CanvasTexture 纹理 (暗色剧场卡片)
function getOrCreateCardTexture(
  item: ShelfItem,
  isActive: boolean,
  textureCache: Map<string, THREE.CanvasTexture>
): THREE.CanvasTexture {
  const cover = item.covers[0] ?? "";
  const cacheKey = `${item.id}_${cover}_${isActive ? "1" : "0"}`;
  const cachedTexture = textureCache.get(cacheKey);
  if (cachedTexture) {
    textureCache.delete(cacheKey);
    textureCache.set(cacheKey, cachedTexture);
    return cachedTexture;
  }

  const w = 640;
  const h = 800;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  if (!ctx) {
    textureCache.set(cacheKey, texture);
    return texture;
  }

  // 1. 卡片主体背景 - 极度通透的深黑灰液态玻璃底板
  drawRoundedRect(ctx, 14, 14, w - 28, h - 28, 36);
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  if (isActive) {
    bgGrad.addColorStop(0, "rgba(34, 34, 42, 0.90)");
    bgGrad.addColorStop(0.35, "rgba(18, 18, 24, 0.94)");
    bgGrad.addColorStop(1, "rgba(6, 6, 8, 0.98)");
  } else {
    bgGrad.addColorStop(0, "rgba(20, 20, 26, 0.68)");
    bgGrad.addColorStop(0.5, "rgba(10, 10, 14, 0.78)");
    bgGrad.addColorStop(1, "rgba(3, 3, 5, 0.90)");
  }
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // 2. 暖中性细边，保持封面成为卡片最强色源
  ctx.save();
  drawRoundedRect(ctx, 14, 14, w - 28, h - 28, 36);
  if (isActive) {
    ctx.strokeStyle = "rgba(238, 226, 208, 0.22)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else {
    ctx.strokeStyle = "rgba(220, 210, 194, 0.10)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.restore();

  // 5. 封面绘制 (Squircle 圆角图片与倒角高光)
  const coverSize = 400;
  const coverX = (w - coverSize) / 2;
  const coverY = 92;

  const img = getOrLoadCoverImage(cover, () => {
    if (textureCache.get(cacheKey) !== texture) return;
    const loadedImg = coverImageCache.get(cover);
    if (!loadedImg || loadedImg.naturalWidth <= 0) return;
    ctx.save();
    drawRoundedRect(ctx, coverX, coverY, coverSize, coverSize, 28);
    ctx.clip();
    ctx.drawImage(loadedImg, coverX, coverY, coverSize, coverSize);
    const glassSheen = ctx.createLinearGradient(
      coverX,
      coverY,
      coverX + coverSize,
      coverY + coverSize
    );
    glassSheen.addColorStop(0, "rgba(255, 255, 255, 0.05)");
    glassSheen.addColorStop(0.3, "rgba(255, 255, 255, 0.015)");
    glassSheen.addColorStop(0.6, "transparent");
    glassSheen.addColorStop(1, "rgba(0, 0, 0, 0.18)");
    ctx.fillStyle = glassSheen;
    ctx.fillRect(coverX, coverY, coverSize, coverSize);
    ctx.restore();
    texture.needsUpdate = true;
  });

  ctx.save();
  drawRoundedRect(ctx, coverX, coverY, coverSize, coverSize, 28);
  ctx.clip();

  if (img) {
    ctx.drawImage(img, coverX, coverY, coverSize, coverSize);
  } else {
    const vinylGrad = ctx.createRadialGradient(
      w / 2,
      coverY + coverSize / 2,
      12,
      w / 2,
      coverY + coverSize / 2,
      coverSize / 2
    );
    vinylGrad.addColorStop(0, "#222228");
    vinylGrad.addColorStop(0.3, "#141418");
    vinylGrad.addColorStop(0.7, "#0c0c10");
    vinylGrad.addColorStop(1, "#040406");
    ctx.fillStyle = vinylGrad;
    ctx.fillRect(coverX, coverY, coverSize, coverSize);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 2;
    for (let r = 35; r < coverSize / 2; r += 18) {
      ctx.beginPath();
      ctx.arc(w / 2, coverY + coverSize / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = isActive ? "rgba(255, 255, 255, 0.85)" : "rgba(255, 255, 255, 0.35)";
    ctx.beginPath();
    ctx.arc(w / 2, coverY + coverSize / 2, 36, 0, Math.PI * 2);
    ctx.fill();
  }

  // 封面斜向镜面折射光
  const glassSheen = ctx.createLinearGradient(
    coverX,
    coverY,
    coverX + coverSize,
    coverY + coverSize
  );
  glassSheen.addColorStop(0, "rgba(255, 255, 255, 0.08)");
  glassSheen.addColorStop(0.3, "rgba(255, 255, 255, 0.02)");
  glassSheen.addColorStop(0.6, "transparent");
  glassSheen.addColorStop(1, "rgba(0, 0, 0, 0.25)");
  ctx.fillStyle = glassSheen;
  ctx.fillRect(coverX, coverY, coverSize, coverSize);
  ctx.restore();

  // 6. 卡片大标题 (智能字号自适应，优先 Apple/苹方 高清字体栈)
  ctx.fillStyle = isActive ? "#FFFFFF" : "rgba(255, 255, 255, 0.88)";
  if (item.title.length > 24) {
    ctx.font =
      "bold 24px -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif";
  } else if (item.title.length > 16) {
    ctx.font =
      "bold 28px -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif";
  } else {
    ctx.font =
      "bold 32px -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif";
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  const titleText = item.title.length > 28 ? item.title.slice(0, 27) + "…" : item.title;
  ctx.fillText(titleText, w / 2, 545);

  // 7. 副标题与曲目计数
  ctx.fillStyle = isActive ? "rgba(255, 255, 255, 0.72)" : "rgba(255, 255, 255, 0.45)";
  ctx.font =
    "500 18px -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif";
  const subtitleText = item.subtitle.length > 28 ? item.subtitle.slice(0, 27) + "…" : item.subtitle;
  ctx.fillText(subtitleText, w / 2, 586);

  // 8. 底部操作按键 (透明液态玻璃胶囊)
  ctx.save();
  const btnY = 648;
  const btnW = 290;
  const btnH = 58;
  const btnX = (w - btnW) / 2;

  drawRoundedRect(ctx, btnX, btnY, btnW, btnH, 29);
  if (isActive) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.20)";
  } else {
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
  }
  ctx.fill();
  ctx.strokeStyle = "rgba(238, 226, 208, 0.16)";
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = "#FFFFFF";
  ctx.font =
    "600 19px -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const btnText = item.type === "playlist" ? "播放歌单 · 查看详情" : "播放";
  ctx.fillText(btnText, w / 2, btnY + btnH / 2);
  ctx.restore();

  texture.needsUpdate = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

// 辅助绘制圆角矩形
function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function shuffleSongs(songs: Song[]): Song[] {
  const next = [...songs];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

export const Shelf3DView: React.FC<Shelf3DViewProps> = ({
  isOpen = true,
  className = "",
  defaultMode = "stage",
  transparentBg = false,
  onClose,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Store states
  const rawSongs = usePlaylistStore((state) => state.songs);
  const recentPlayedSongs = usePlaylistStore((state) => state.recentPlayed);
  const currentPlayingSong = usePlayerStore((state) => state.currentSong);
  const isAudioPlaying = usePlaybackClock((state) => state.isPlaying);
  const togglePlay = useAudioStore((state) => (state as any).togglePlay || (state as any).toggle);
  const setQueue = useQueueStore((state) => state.setQueue);
  const addToQueue = useQueueStore((state) => state.addToQueue);
  const playlistGroups = usePlaylistGroupStore((state) => state.groups);
  const userPlaylists = useUserAccountStore((state) => state.userPlaylists);
  const favorites = useFavoritesStore((state) => state.favorites);
  const toggleFavorite = useFavoritesStore((state) => state.toggleFavorite);
  const isFavorite = useFavoritesStore((state) => state.isFavorite);
  const closePanel = usePanelStore((state) => state.closePanel);
  const { playTrackWithPipeline } = useIntegratedAudioPipeline();

  // 离线曲库数据
  const offlineRecords = useOfflineDownloadStore((state) => state.offlineRecords);
  const loadOfflineRecords = useOfflineDownloadStore((state) => state.loadOfflineRecords);

  useEffect(() => {
    if (isOpen) {
      loadOfflineRecords();
    }
  }, [isOpen, loadOfflineRecords]);

  const offlineSongs = useMemo<Song[]>(() => {
    return (offlineRecords || []).map((r) => ({
      id: r.songId,
      title: r.title || "离线曲目",
      artist: r.artist || "未知歌手",
      album: r.album || "",
      duration: r.duration || 0,
      cover: r.cover || "/default-cover.svg",
      lyrics: r.lyrics,
      translationLyrics: r.translationLyrics,
      source: (r.source as any) || "offline",
      audioUrl: `offline://${r.songId}`,
      format: (r as any).format,
    }));
  }, [offlineRecords]);

  // Local state
  const [displayMode, setDisplayMode] = useState<ShelfDisplayMode>(defaultMode);
  const [browseType, setBrowseType] = useState<ShelfBrowseType>("playlists");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [showDetailPanel, setShowDetailPanel] = useState<boolean>(false);
  const [cloudTracks, setCloudTracks] = useState<Record<string, Song[] | "error">>({});
  // 面板常驻不卸载：关闭唱片架时一并收起列表，下次打开从唱片开始
  if (!isOpen && showDetailPanel) setShowDetailPanel(false);
  const isAudioPlayingRef = useRef(isAudioPlaying);
  const currentPlayingSongRef = useRef(currentPlayingSong);
  const displayModeRef = useRef(displayMode);
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    isAudioPlayingRef.current = isAudioPlaying;
    currentPlayingSongRef.current = currentPlayingSong;
  }, [isAudioPlaying, currentPlayingSong]);

  useEffect(() => {
    displayModeRef.current = displayMode;
  }, [displayMode]);

  const shelfSources = useMemo(
    () => ({
      songs: rawSongs,
      offlineSongs,
      favorites,
      recent: recentPlayedSongs,
      groups: playlistGroups,
      cloudPlaylists: userPlaylists,
      // isOpen 变化时重读：自建歌单直接写在 localStorage，没有订阅
      customPlaylists: isOpen ? readCustomPlaylists() : [],
    }),
    [rawSongs, offlineSongs, favorites, recentPlayedSongs, playlistGroups, userPlaylists, isOpen]
  );
  const activeShelfItems = useMemo<ShelfItem[]>(
    () =>
      filterShelfItems(
        browseType === "playlists"
          ? buildPlaylistItems(shelfSources)
          : buildTrackItems(getBrowseSongs(browseType, shelfSources)),
        searchQuery
      ),
    [shelfSources, browseType, searchQuery]
  );

  // 记住选中的是哪一张而不是第几张：播放后列表顺序会变，不能跳到别的唱片上
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeIndex = useMemo(
    () =>
      Math.max(
        0,
        activeShelfItems.findIndex((item) => item.id === activeId)
      ),
    [activeShelfItems, activeId]
  );
  const activeIndexRef = useRef<number>(0);
  const shelfItemsRef = useRef<ShelfItem[]>(activeShelfItems);
  const currentItem: ShelfItem | undefined = activeShelfItems[activeIndex];

  const viewport = useViewportSize();
  const layout = useMemo(
    () => computeShelfLayout(viewport.width, viewport.height, showDetailPanel, FRONT_CARD),
    [viewport, showDetailPanel]
  );
  const layoutRef = useRef(layout);
  useLayoutEffect(() => {
    layoutRef.current = layout;
  }, [layout]);

  // Interaction & Physics refs
  const isDraggingRef = useRef(false);
  const dragVelocityRef = useRef(0);
  const lastDragTimeRef = useRef(0);
  const prevMouseXRef = useRef(0);
  const mouseDownPosRef = useRef({ x: 0, y: 0 });
  const hasDraggedRef = useRef(false);
  const targetScrollRef = useRef(0);
  const currentScrollRef = useRef(0);
  const lastDetentStepRef = useRef(0);
  const reactUpdateTimerRef = useRef<NodeJS.Timeout | null>(null);
  const modeBlendRef = useRef(displayMode === "side" ? 1.0 : 0.0);
  const targetModeBlendRef = useRef(displayMode === "side" ? 1.0 : 0.0);
  const scrollVelocityRef = useRef(0);
  const modeBlendVelocityRef = useRef(0);
  const activePointerIdRef = useRef<number | null>(null);

  // Mouse Parallax & 3D Gyroscope Tilt
  const mouseParallaxRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });

  // Three.js References
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cardsGroupRef = useRef<THREE.Group | null>(null);
  const contactShadowMeshRef = useRef<THREE.Mesh | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const [webglStatus, setWebglStatus] = useState<"ready" | "unavailable" | "lost">("ready");
  const [rendererGeneration, setRendererGeneration] = useState(0);

  // Virtualized Card Meshes
  interface CardSlot {
    mesh: THREE.Mesh;
    currentItemId: string | null;
    isActive: boolean;
    edgeMaterial: THREE.MeshBasicMaterial;
  }
  const cardSlotsRef = useRef<CardSlot[]>([]);

  useLayoutEffect(() => {
    if (shelfItemsRef.current === activeShelfItems) return;
    shelfItemsRef.current = activeShelfItems;
    activeIndexRef.current = activeIndex;
    targetScrollRef.current = activeIndex;
    currentScrollRef.current = activeIndex;
    lastDetentStepRef.current = activeIndex;
    scrollVelocityRef.current = 0;
  }, [activeShelfItems, activeIndex]);

  // 切换展示模式 (Side Shelf ⇋ Stage Shelf)
  const toggleDisplayMode = useCallback(() => {
    playModeSwitchTick();
    setDisplayMode((prev) => {
      const next = prev === "stage" ? "side" : "stage";
      targetModeBlendRef.current = next === "side" ? 1.0 : 0.0;
      return next;
    });
  }, []);

  // 换分类或改搜索词后从第一张开始
  const handleBrowseTypeChange = useCallback((nextBrowseType: ShelfBrowseType) => {
    playTactileTick({ type: "snap" });
    setBrowseType(nextBrowseType);
    setActiveId(null);
  }, []);
  const handleQueryChange = useCallback((nextQuery: string) => {
    setSearchQuery(nextQuery);
    setActiveId(null);
  }, []);

  // The renderer lifetime follows panel/renderer lifecycle only. Playback and mode state
  // are sampled from refs so play/pause never rebuilds WebGL resources.
  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let scene: THREE.Scene | null = null;
    let camera: THREE.PerspectiveCamera | null = null;
    let renderer: THREE.WebGLRenderer | null = null;
    let floorGeo: THREE.PlaneGeometry | null = null;
    let floorMat: THREE.MeshStandardMaterial | null = null;
    let floorSeamGeo: THREE.PlaneGeometry | null = null;
    let floorSeamMat: THREE.MeshBasicMaterial | null = null;
    let shadowTexture: THREE.Texture | null = null;
    let contactShadowGeo: THREE.PlaneGeometry | null = null;
    let contactShadowMat: THREE.MeshBasicMaterial | null = null;
    let particleGeo: THREE.BufferGeometry | null = null;
    let particleMat: THREE.PointsMaterial | null = null;
    let cardGeo: THREE.PlaneGeometry | null = null;
    let edgeGeo: THREE.ShapeGeometry | null = null;
    let slots: CardSlot[] = [];
    const sceneTextureCache = new Map<string, THREE.CanvasTexture>();
    let frameRequestId: number | null = null;
    let animationRunning = false;
    let effectActive = true;
    let contextLost = false;
    let lastFrameTime: number | null = null;
    let lowEnvelope = 0;
    let highEnvelope = 0;
    let audioWasValid = false;
    let qualityTier = 0;
    let pixelRatio = 0;
    let adaptiveQualityActive = false;
    let slowFpsDurationMs = 0;
    let fastFpsDurationMs = 0;
    let nextQualityCheckAt = 0;
    let frameTimes: number[] = [];
    let frameTimeHead = 0;
    let disposed = false;
    let rendererLifecycleDisposed = false;
    let teardownRendererLifecycle: (() => void) | null = null;
    let frameSubscription: VisualFrameHandle | null = null;

    const stopAnimation = () => {
      // S5-3：flag on 时排帧权在 visualRuntime，停止循环就是退订。
      frameSubscription?.stop();
      frameSubscription = null;
      if (frameRequestId !== null) {
        cancelRaf(frameRequestId);
        frameRequestId = null;
      }
      animFrameRef.current = null;
      animationRunning = false;
      lastFrameTime = null;
    };

    const disposeScene = () => {
      if (disposed) return;
      disposed = true;
      stopAnimation();
      if (reactUpdateTimerRef.current) {
        clearTimeout(reactUpdateTimerRef.current);
        reactUpdateTimerRef.current = null;
      }
      slots.forEach(({ mesh, edgeMaterial }) => {
        scene?.remove(mesh);
        (mesh.material as THREE.Material).dispose();
        edgeMaterial.dispose();
      });
      sceneTextureCache.forEach((texture) => texture.dispose());
      sceneTextureCache.clear();
      cardGeo?.dispose();
      edgeGeo?.dispose();
      particleGeo?.dispose();
      particleMat?.dispose();
      floorGeo?.dispose();
      floorMat?.dispose();
      floorSeamGeo?.dispose();
      floorSeamMat?.dispose();
      contactShadowGeo?.dispose();
      contactShadowMat?.dispose();
      shadowTexture?.dispose();
      renderer?.dispose();
      if (sceneRef.current === scene) sceneRef.current = null;
      if (cameraRef.current === camera) cameraRef.current = null;
      if (rendererRef.current === renderer) rendererRef.current = null;
      if (cardsGroupRef.current && scene?.children.includes(cardsGroupRef.current)) {
        cardsGroupRef.current = null;
      }
      contactShadowMeshRef.current = null;
      cardSlotsRef.current = [];
    };

    const qualityForWidth = (width: number) => (width < 768 ? 2 : width < 1280 ? 1 : 0);
    const pixelRatioCaps = [1.75, 1.35, 1.0];
    const particleCounts = [42, 22, 8];
    const applyQuality = (nextTier: number) => {
      qualityTier = Math.max(0, Math.min(2, nextTier));
      if (particleGeo) particleGeo.setDrawRange(0, particleCounts[qualityTier]);
      const desiredPixelRatio = Math.min(window.devicePixelRatio || 1, pixelRatioCaps[qualityTier]);
      if (renderer && Math.abs(desiredPixelRatio - pixelRatio) > 0.01) {
        renderer.setPixelRatio(desiredPixelRatio);
        pixelRatio = desiredPixelRatio;
      }
      if (renderer) {
        renderer.setSize(
          Math.max(1, container.clientWidth),
          Math.max(1, container.clientHeight),
          false
        );
      }
    };

    const trimSceneTextureCache = () => {
      if (sceneTextureCache.size <= MAX_SCENE_TEXTURES) return;
      const activeTextures = new Set(
        slots
          .map((slot) => (slot.mesh.material as THREE.MeshStandardMaterial).map)
          .filter((texture): texture is THREE.Texture => texture !== null)
      );
      for (const [key, texture] of sceneTextureCache) {
        if (sceneTextureCache.size <= MAX_SCENE_TEXTURES) break;
        if (activeTextures.has(texture)) continue;
        sceneTextureCache.delete(key);
        texture.dispose();
      }
    };

    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = reducedMotionQuery.matches;

    try {
      const width = Math.max(1, container.clientWidth || window.innerWidth);
      const height = Math.max(1, container.clientHeight || window.innerHeight);
      qualityTier = qualityForWidth(width);

      const sceneInstance = new THREE.Scene();
      scene = sceneInstance;
      sceneInstance.fog = new THREE.FogExp2(0x080706, 0.022);
      sceneRef.current = sceneInstance;

      const cameraInstance = new THREE.PerspectiveCamera(SHELF_FOV, width / height, 0.1, 100);
      camera = cameraInstance;
      cameraInstance.position.set(0, 0.35, layoutRef.current.distance);
      // 机位跟着窗口大小和曲目列表走：distance / offsetX / offsetY 各一根弹簧
      const viewSprings = [layoutRef.current.distance, 0, layoutRef.current.offsetY].map(
        (position) => ({ position, velocity: 0 })
      );
      cameraRef.current = cameraInstance;

      const rendererInstance = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
      renderer = rendererInstance;
      rendererInstance.toneMapping = THREE.ACESFilmicToneMapping;
      rendererInstance.toneMappingExposure = 1.0;
      rendererRef.current = rendererInstance;

      const ambientLight = new THREE.AmbientLight(0xe8e2d8, 0.72);
      sceneInstance.add(ambientLight);
      const mainLight = new THREE.PointLight(0xf3e7d5, 2.5, 24);
      mainLight.position.set(0, 3.6, 4.8);
      sceneInstance.add(mainLight);
      const fillLight = new THREE.PointLight(0xd8d5cf, 0.95, 20);
      fillLight.position.set(-4.5, -0.4, 3.5);
      sceneInstance.add(fillLight);
      const rimLight = new THREE.DirectionalLight(0xe4ddd2, 0.8);
      rimLight.position.set(6, 6, -2);
      sceneInstance.add(rimLight);

      const cardsGroup = new THREE.Group();
      cardsGroupRef.current = cardsGroup;
      sceneInstance.add(cardsGroup);

      floorGeo = new THREE.PlaneGeometry(60, 60, 24, 24);
      floorMat = new THREE.MeshStandardMaterial({
        color: 0x11100e,
        roughness: 0.9,
        metalness: 0.04,
      });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -2.0;
      sceneInstance.add(floor);

      floorSeamGeo = new THREE.PlaneGeometry(60, 0.012);
      floorSeamMat = new THREE.MeshBasicMaterial({
        color: 0x62584b,
        transparent: true,
        opacity: 0.09,
        depthWrite: false,
      });
      [-3.8, -6.2].forEach((z) => {
        const seam = new THREE.Mesh(floorSeamGeo!, floorSeamMat!);
        seam.rotation.x = -Math.PI / 2;
        seam.position.set(0, -1.988, z);
        sceneInstance.add(seam);
      });

      const shadowCanvas = document.createElement("canvas");
      shadowCanvas.width = 512;
      shadowCanvas.height = 512;
      const shadowContext = shadowCanvas.getContext("2d");
      if (shadowContext) {
        const gradient = shadowContext.createRadialGradient(256, 256, 10, 256, 256, 240);
        gradient.addColorStop(0, "rgba(224, 208, 183, 0.24)");
        gradient.addColorStop(0.32, "rgba(204, 185, 156, 0.12)");
        gradient.addColorStop(0.68, "rgba(166, 148, 122, 0.035)");
        gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
        shadowContext.fillStyle = gradient;
        shadowContext.fillRect(0, 0, 512, 512);
        shadowTexture = new THREE.CanvasTexture(shadowCanvas);
      } else {
        shadowTexture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat);
        shadowTexture.needsUpdate = true;
      }
      contactShadowGeo = new THREE.PlaneGeometry(5.2, 3.2);
      const contactShadowMaterial = new THREE.MeshBasicMaterial({
        map: shadowTexture,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      contactShadowMat = contactShadowMaterial;
      const contactShadowMesh = new THREE.Mesh(contactShadowGeo, contactShadowMaterial);
      contactShadowMesh.rotation.x = -Math.PI / 2;
      contactShadowMesh.position.set(0, -1.985, 0.9);
      contactShadowMeshRef.current = contactShadowMesh;
      sceneInstance.add(contactShadowMesh);

      const particleCount = particleCounts[qualityTier];
      particleGeo = new THREE.BufferGeometry();
      const particlePositions = new Float32Array(42 * 3);
      for (let p = 0; p < 42; p += 1) {
        const offset = p * 3;
        particlePositions[offset] = (Math.random() - 0.5) * 26;
        particlePositions[offset + 1] = Math.random() * 5 + 2.0;
        particlePositions[offset + 2] = -Math.random() * 13 - 1.5;
      }
      particleGeo.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
      particleGeo.setDrawRange(0, particleCount);
      particleMat = new THREE.PointsMaterial({
        size: 0.055,
        color: 0xa99c89,
        transparent: true,
        opacity: 0.14,
        blending: THREE.NormalBlending,
        depthWrite: false,
      });
      const particles = new THREE.Points(particleGeo, particleMat);
      particles.visible = !reducedMotionRef.current;
      sceneInstance.add(particles);

      cardGeo = new THREE.PlaneGeometry(1.95, 2.45);
      const edgeShape = new THREE.Shape();
      edgeShape.moveTo(-0.955, -1.205);
      edgeShape.lineTo(0.955, -1.205);
      edgeShape.lineTo(0.955, 1.205);
      edgeShape.lineTo(-0.955, 1.205);
      edgeShape.closePath();
      const edgeHole = new THREE.Path();
      edgeHole.moveTo(-0.935, -1.185);
      edgeHole.lineTo(-0.935, 1.185);
      edgeHole.lineTo(0.935, 1.185);
      edgeHole.lineTo(0.935, -1.185);
      edgeHole.closePath();
      edgeShape.holes.push(edgeHole);
      edgeGeo = new THREE.ShapeGeometry(edgeShape);
      slots = [];
      for (let i = 0; i < SHELF_MAX_RENDER; i += 1) {
        const cardMat = new THREE.MeshStandardMaterial({
          roughness: 0.56,
          metalness: 0.08,
          transparent: true,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(cardGeo, cardMat);
        mesh.userData = { slotIndex: i };
        const edgeMaterial = new THREE.MeshBasicMaterial({
          color: 0xe8d4b8,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const edgeLight = new THREE.Mesh(edgeGeo, edgeMaterial);
        edgeLight.position.z = 0.012;
        edgeLight.renderOrder = 2;
        mesh.add(edgeLight);
        cardsGroup.add(mesh);
        slots.push({ mesh, currentItemId: null, isActive: false, edgeMaterial });
      }
      cardSlotsRef.current = slots;
      targetModeBlendRef.current = displayModeRef.current === "side" ? 1 : 0;
      applyQuality(qualityTier);

      lastDetentStepRef.current = Math.round(currentScrollRef.current);
      let afterglowPhase = 0;
      let revealRendererStatus = true;
      const onAnimationFrame = (time: number, runtimeDeltaMs?: number) => {
        frameRequestId = null;
        animFrameRef.current = null;
        // 隐藏门控由 visualRuntime 统一负责；旧路径仍自查 visibilityState。
        if (
          !effectActive ||
          contextLost ||
          (!featureFlags.visualRuntime && document.visibilityState === "hidden")
        ) {
          stopAnimation();
          return;
        }

        // flag on 用 runtime 下发的 delta（首帧 16.67ms、上限 50ms），保持旧 32ms 上限。
        const dt =
          runtimeDeltaMs !== undefined
            ? Math.max(0, Math.min(0.032, runtimeDeltaMs / 1000))
            : lastFrameTime === null
              ? 1 / 60
              : Math.max(0, Math.min(0.032, (time - lastFrameTime) / 1000));
        lastFrameTime = time;
        const dtMs = dt * 1000;

        frameTimes.push(time);
        while (frameTimeHead < frameTimes.length && frameTimes[frameTimeHead] < time - 5000) {
          frameTimeHead += 1;
        }
        if (time >= nextQualityCheckAt) {
          const elapsed = Math.max(1, time - (nextQualityCheckAt - 1000));
          if (time - (frameTimes[frameTimeHead] ?? time) >= 4500) {
            const sampleSpan = Math.min(5000, time - frameTimes[frameTimeHead]);
            const averageFps =
              ((frameTimes.length - frameTimeHead) * 1000) / Math.max(1, sampleSpan);
            if (averageFps < 45) {
              slowFpsDurationMs += elapsed;
              fastFpsDurationMs = 0;
            } else if (averageFps > 55) {
              fastFpsDurationMs += elapsed;
              slowFpsDurationMs = 0;
            } else {
              slowFpsDurationMs = 0;
              fastFpsDurationMs = 0;
            }
            if (slowFpsDurationMs >= 3000 && qualityTier < 2) {
              adaptiveQualityActive = true;
              slowFpsDurationMs = 0;
              applyQuality(qualityTier + 1);
            } else if (fastFpsDurationMs >= 10_000 && qualityTier > 0) {
              adaptiveQualityActive = true;
              fastFpsDurationMs = 0;
              applyQuality(qualityTier - 1);
            }
          }
          nextQualityCheckAt = time + 1000;
          if (frameTimeHead > 240) {
            frameTimes = frameTimes.slice(frameTimeHead);
            frameTimeHead = 0;
          }
        }

        const scrollState = stepCriticalSpring(
          { position: currentScrollRef.current, velocity: scrollVelocityRef.current },
          targetScrollRef.current,
          dt,
          isDraggingRef.current ? 24 : 18
        );
        currentScrollRef.current = scrollState.position;
        scrollVelocityRef.current = scrollState.velocity;
        const scrollPos = scrollState.position;
        const centerVirtualIndex = clampIndex(
          Math.round(scrollPos),
          Math.max(1, shelfItemsRef.current.length)
        );

        const modeState = reducedMotionRef.current
          ? { position: targetModeBlendRef.current, velocity: 0 }
          : stepCriticalSpring(
              { position: modeBlendRef.current, velocity: modeBlendVelocityRef.current },
              targetModeBlendRef.current,
              dt,
              16
            );
        modeBlendRef.current = modeState.position;
        modeBlendVelocityRef.current = modeState.velocity;
        const modeBlend = modeState.position;
        const scrollVelocity = scrollState.velocity;
        const dynamicBankRoll = Math.max(-0.15, Math.min(0.15, scrollVelocity * 0.012));
        const dynamicYawLead = Math.max(-0.12, Math.min(0.12, scrollVelocity * 0.01));

        if (centerVirtualIndex !== lastDetentStepRef.current) {
          const detentVelocity = Math.abs(scrollVelocity);
          playMechanicalGearTick(centerVirtualIndex, 1.0 + Math.min(detentVelocity, 1.5));
          lastDetentStepRef.current = centerVirtualIndex;
          const currentItems = shelfItemsRef.current;
          if (currentItems.length > 0) {
            activeIndexRef.current = centerVirtualIndex;
            if (!reactUpdateTimerRef.current) {
              reactUpdateTimerRef.current = setTimeout(() => {
                reactUpdateTimerRef.current = null;
                setActiveId(shelfItemsRef.current[activeIndexRef.current]?.id ?? null);
              }, 40);
            }
          }
        }

        const parallax = mouseParallaxRef.current;
        const parallaxAlpha = 1 - Math.exp(-dt * 12);
        parallax.x += (parallax.targetX - parallax.x) * parallaxAlpha;
        parallax.y += (parallax.targetY - parallax.y) * parallaxAlpha;
        const dollyZ = Math.sin(modeBlend * Math.PI) * 0.28;
        cameraInstance.position.x = parallax.x * 0.65;
        cameraInstance.position.y = 0.35 + parallax.y * 0.4;
        const viewTargets = [
          layoutRef.current.distance,
          layoutRef.current.offsetX,
          layoutRef.current.offsetY,
        ];
        viewSprings.forEach((spring, i) => {
          const next = reducedMotionRef.current
            ? { position: viewTargets[i], velocity: 0 }
            : stepCriticalSpring(spring, viewTargets[i], dt, 12);
          spring.position = next.position;
          spring.velocity = next.velocity;
        });
        cameraInstance.position.z = viewSprings[0].position - dollyZ;
        cameraInstance.lookAt(0, 0, 0);
        const viewWidth = Math.max(1, container.clientWidth);
        const viewHeight = Math.max(1, container.clientHeight);
        cameraInstance.setViewOffset(
          viewWidth,
          viewHeight,
          viewSprings[1].position,
          viewSprings[2].position,
          viewWidth,
          viewHeight
        );

        const shadowX = THREE.MathUtils.lerp(0, -0.32, modeBlend);
        contactShadowMeshRef.current?.position.set(
          shadowX,
          -1.985,
          THREE.MathUtils.lerp(0.9, 0.8, modeBlend)
        );

        let audioIsValid = false;
        let lowTarget = 0;
        let highTarget = 0;
        if (
          !reducedMotionRef.current &&
          isAudioPlayingRef.current &&
          currentPlayingSongRef.current
        ) {
          try {
            const audioContext = getAudioContext();
            const sharedAnalyser = analyserHub.getAnalyser();
            if (audioContext?.state === "running" && sharedAnalyser) {
              const frequencyData = analyserHub.getFrequencyData();
              lowTarget = readBandEnergy(
                frequencyData,
                audioContext.sampleRate,
                analyserHub.fftSize,
                35,
                180
              );
              highTarget = readBandEnergy(
                frequencyData,
                audioContext.sampleRate,
                analyserHub.fftSize,
                3200,
                12000
              );
              audioIsValid = true;
            }
          } catch {
            audioIsValid = false;
          }
        }
        if (!audioIsValid) {
          lowTarget = 0;
          highTarget = 0;
          lowEnvelope = approachEnvelope(lowEnvelope, 0, dtMs, 80, 300);
          highEnvelope = approachEnvelope(highEnvelope, 0, dtMs, 80, 300);
          audioWasValid = false;
        } else {
          const attackMs = audioWasValid ? 80 : 400;
          lowEnvelope = approachEnvelope(lowEnvelope, lowTarget, dtMs, attackMs, 300);
          highEnvelope = approachEnvelope(highEnvelope, highTarget, dtMs, attackMs, 300);
          audioWasValid = true;
        }

        afterglowPhase += dt;
        const slowAfterglow = reducedMotionRef.current
          ? 0
          : 0.012 * (0.5 + 0.5 * Math.sin(afterglowPhase * 0.28));
        contactShadowMaterial.opacity = 0.22 + slowAfterglow + lowEnvelope * 0.12;

        const currentItems = shelfItemsRef.current;
        const totalItems = currentItems.length;
        let textureCacheNeedsTrim = false;
        if (totalItems > 0) {
          for (let k = 0; k < SHELF_MAX_RENDER; k += 1) {
            const slot = slots[k];
            if (!slot) continue;
            const slotRelOffset = k - HALF_WINDOW;
            const fractionalOffset = slotRelOffset - (scrollPos - centerVirtualIndex);
            const absOffset = Math.abs(fractionalOffset);
            const item = currentItems[centerVirtualIndex + slotRelOffset];
            // 到头就停：两端之外不再拿别的歌单循环填充
            if (!item) {
              slot.mesh.visible = false;
              continue;
            }
            const isSlotActive = absOffset < 0.5;
            const stableItemKey = `${item.id}_${item.covers[0] ?? ""}`;
            if (slot.currentItemId !== stableItemKey || slot.isActive !== isSlotActive) {
              const targetTexture = getOrCreateCardTexture(item, isSlotActive, sceneTextureCache);
              const material = slot.mesh.material as THREE.MeshStandardMaterial;
              if (material.map !== targetTexture) {
                material.map = targetTexture;
                material.needsUpdate = true;
              }
              slot.currentItemId = stableItemKey;
              slot.isActive = isSlotActive;
              textureCacheNeedsTrim = true;
            }

            const sign = Math.sign(fractionalOffset);
            const nearOffset = Math.min(absOffset, 1.0);
            const farOffset = Math.max(0, absOffset - 1.0);
            const stageX = sign * (nearOffset * 1.9 + farOffset * 1.22);
            const stageY = -nearOffset * 0.015 - farOffset * 0.025;
            const stageZ = 1.15 - nearOffset * 0.85 - farOffset * 0.65;
            const stageRotY = -Math.atan2(stageX, 4.0 - stageZ) * 1.25 + dynamicYawLead;
            const stageRotX = parallax.y * 0.08;
            const stageRotZ = -parallax.x * 0.02 + dynamicBankRoll;
            const centerOvershoot = Math.max(0, 1.0 - absOffset * 2.0);
            const stageScale =
              1.22 - nearOffset * 0.26 - farOffset * 0.05 + centerOvershoot * 0.025;

            const sideCenterX = -0.32;
            const sideStepX =
              sign < 0 ? nearOffset * 1.45 + farOffset * 0.6 : nearOffset * 1.65 + farOffset * 0.72;
            const sideX = sideCenterX + sign * sideStepX;
            const sideY = -nearOffset * 0.015 - farOffset * 0.025;
            const sideZ = 1.2 - nearOffset * 0.55 - farOffset * 0.4;
            const flipProgress = Math.max(-1.0, Math.min(1.0, fractionalOffset / 0.85));
            const smoothFlip = Math.sign(flipProgress) * Math.pow(Math.abs(flipProgress), 0.75);
            const sideRotY = -smoothFlip * THREE.MathUtils.degToRad(55) + dynamicYawLead * 0.6;
            const sideRotX = 0.03 + parallax.y * 0.07;
            const sideRotZ = -parallax.x * 0.015 + dynamicBankRoll * 0.6;
            const sideScale = 1.2 - nearOffset * 0.24 - farOffset * 0.05 + centerOvershoot * 0.02;

            slot.mesh.position.set(
              THREE.MathUtils.lerp(stageX, sideX, modeBlend),
              THREE.MathUtils.lerp(stageY, sideY, modeBlend),
              THREE.MathUtils.lerp(stageZ, sideZ, modeBlend)
            );
            slot.mesh.rotation.set(
              THREE.MathUtils.lerp(stageRotX, sideRotX, modeBlend),
              THREE.MathUtils.lerp(stageRotY, sideRotY, modeBlend),
              THREE.MathUtils.lerp(stageRotZ, sideRotZ, modeBlend)
            );
            const scale = THREE.MathUtils.lerp(stageScale, sideScale, modeBlend);
            slot.mesh.scale.set(scale, scale, scale);

            const farFade = THREE.MathUtils.smoothstep(absOffset, 2, 5.5);
            const material = slot.mesh.material as THREE.MeshStandardMaterial;
            material.opacity = 1 - farFade * 0.7;
            slot.edgeMaterial.opacity = isSlotActive ? highEnvelope * 0.65 : 0;
            slot.mesh.visible = material.opacity > 0.01;
          }
          if (textureCacheNeedsTrim) trimSceneTextureCache();
        } else {
          slots.forEach((slot) => {
            slot.mesh.visible = false;
          });
        }

        try {
          rendererInstance.render(sceneInstance, cameraInstance);
        } catch {
          teardownRendererLifecycle?.();
          setWebglStatus("unavailable");
          return;
        }
        if (revealRendererStatus) {
          revealRendererStatus = false;
          setWebglStatus("ready");
        }
        // flag on 时 runtime 自己续排下一帧，这里只留旧路径。
        if (!featureFlags.visualRuntime) {
          frameRequestId = requestRaf(onAnimationFrame);
          animFrameRef.current = frameRequestId;
        }
      };

      const startAnimation = () => {
        if (
          !effectActive ||
          animationRunning ||
          contextLost ||
          (!featureFlags.visualRuntime && document.visibilityState === "hidden")
        )
          return;
        animationRunning = true;
        lastFrameTime = null;
        if (featureFlags.visualRuntime) {
          // 单一订阅：hidden 由 runtime 停表，恢复可见后自动续帧。
          frameSubscription = visualRuntime.subscribe("shelf3d", onAnimationFrame);
        } else {
          frameRequestId = requestRaf(onAnimationFrame);
          animFrameRef.current = frameRequestId;
        }
      };

      const onVisibilityChange = () => {
        if (document.visibilityState === "hidden") stopAnimation();
        else startAnimation();
      };
      const onReducedMotionChange = (event: MediaQueryListEvent) => {
        reducedMotionRef.current = event.matches;
        if (event.matches) {
          lowEnvelope = 0;
          highEnvelope = 0;
          audioWasValid = false;
        }
        if (particleGeo) particles.visible = !event.matches;
      };
      const onContextLost = (event: Event) => {
        event.preventDefault();
        contextLost = true;
        stopAnimation();
        setActiveId(shelfItemsRef.current[activeIndexRef.current]?.id ?? null);
        setWebglStatus("lost");
      };
      const onContextRestored = () => {
        if (!effectActive || !contextLost) return;
        contextLost = false;
        setRendererGeneration((generation) => generation + 1);
      };
      const releasePointerOnResize = () => {
        const pointerId = activePointerIdRef.current;
        if (pointerId !== null && canvas.hasPointerCapture(pointerId)) {
          try {
            canvas.releasePointerCapture(pointerId);
          } catch {
            // Resize can race with a browser-driven pointer cancellation.
          }
        }
        activePointerIdRef.current = null;
        isDraggingRef.current = false;
        hasDraggedRef.current = false;
        dragVelocityRef.current = 0;
      };
      const resizeRenderer = () => {
        const nextWidth = Math.max(1, container.clientWidth);
        const nextHeight = Math.max(1, container.clientHeight);
        releasePointerOnResize();
        cameraInstance.aspect = nextWidth / nextHeight;
        cameraInstance.updateProjectionMatrix();
        rendererInstance.setSize(nextWidth, nextHeight, false);
        if (!adaptiveQualityActive) applyQuality(qualityForWidth(nextWidth));
        else applyQuality(qualityTier);
      };

      const resizeObserver =
        typeof ResizeObserver !== "undefined" ? new ResizeObserver(resizeRenderer) : null;
      const teardownRenderer = () => {
        if (rendererLifecycleDisposed) return;
        rendererLifecycleDisposed = true;
        effectActive = false;
        stopAnimation();
        canvas.removeEventListener("webglcontextlost", onContextLost, false);
        canvas.removeEventListener("webglcontextrestored", onContextRestored, false);
        if (!featureFlags.visualRuntime) {
          document.removeEventListener("visibilitychange", onVisibilityChange);
        }
        if (typeof reducedMotionQuery.removeEventListener === "function") {
          reducedMotionQuery.removeEventListener("change", onReducedMotionChange);
        } else {
          reducedMotionQuery.removeListener(onReducedMotionChange);
        }
        resizeObserver?.disconnect();
        if (!resizeObserver) window.removeEventListener("resize", resizeRenderer);
        releasePointerOnResize();
        disposeScene();
      };
      teardownRendererLifecycle = teardownRenderer;

      canvas.addEventListener("webglcontextlost", onContextLost, false);
      canvas.addEventListener("webglcontextrestored", onContextRestored, false);
      // flag on 时元素/视口隐藏由 runtime 单点处理，组件不再自挂监听。
      if (!featureFlags.visualRuntime) {
        document.addEventListener("visibilitychange", onVisibilityChange);
      }
      if (typeof reducedMotionQuery.addEventListener === "function") {
        reducedMotionQuery.addEventListener("change", onReducedMotionChange);
      } else {
        reducedMotionQuery.addListener(onReducedMotionChange);
      }
      resizeObserver?.observe(container);
      if (!resizeObserver) window.addEventListener("resize", resizeRenderer);

      if (frameTimeHead === 0) {
        nextQualityCheckAt = performance.now() + 1000;
      }
      startAnimation();

      return teardownRenderer;
    } catch {
      teardownRendererLifecycle?.();
      effectActive = false;
      disposeScene();
      const failureStatusTimer = setTimeout(() => setWebglStatus("unavailable"), 0);
      return () => {
        clearTimeout(failureStatusTimer);
        teardownRendererLifecycle?.();
        disposeScene();
      };
    }
  }, [isOpen, rendererGeneration]);

  // 滚到指定的一张，超出两端时停在头尾
  const scrollTo = useCallback((index: number) => {
    targetScrollRef.current = clampIndex(
      Math.round(index),
      Math.max(1, shelfItemsRef.current.length)
    );
  }, []);

  const selectFallbackIndex = useCallback((index: number) => {
    const count = shelfItemsRef.current.length;
    if (count <= 0) return;
    const nextIndex = clampIndex(Math.trunc(index), count);
    activeIndexRef.current = nextIndex;
    setActiveId(shelfItemsRef.current[nextIndex].id);
    targetScrollRef.current = nextIndex;
    currentScrollRef.current = nextIndex;
    scrollVelocityRef.current = 0;
  }, []);

  const step = useCallback(
    (delta: number) => {
      if (webglStatus === "ready") scrollTo(targetScrollRef.current + delta);
      else selectFallbackIndex(activeIndexRef.current + delta);
    },
    [webglStatus, scrollTo, selectFallbackIndex]
  );

  const playFrom = useCallback(
    (songs: Song[], start: Song | undefined) => {
      if (!start) return;
      setQueue(songs);
      void playTrackWithPipeline(start);
    },
    [setQueue, playTrackWithPipeline]
  );

  const loadCloudTracks = useCallback(async (cloudId: string): Promise<Song[] | null> => {
    try {
      const songs = await fetchCloudTracks(cloudId);
      setCloudTracks((prev) => ({ ...prev, [cloudId]: songs }));
      return songs;
    } catch {
      setCloudTracks((prev) => ({ ...prev, [cloudId]: "error" }));
      return null;
    }
  }, []);

  // 播放指定卡片 (歌单模式下整单播放，单曲模式下单曲播放)
  const handlePlayShelfItem = useCallback(
    async (index: number) => {
      const cur = activeShelfItems[index];
      if (!cur) return;
      playCardSelectTick();

      if (cur.song) {
        if (currentPlayingSong?.id === cur.song.id) togglePlay?.();
        else
          playFrom(
            activeShelfItems.flatMap((item) => item.songs),
            cur.song
          );
        return;
      }
      if (!cur.cloudId) {
        playFrom(cur.songs, cur.songs[0]);
        return;
      }
      const cached = cloudTracks[cur.cloudId];
      const songs = Array.isArray(cached) ? cached : await loadCloudTracks(cur.cloudId);
      if (songs?.length) playFrom(songs, songs[0]);
      else toast.error(songs ? "这个歌单里没有歌曲" : "歌单没有读取出来，请稍后重试");
    },
    [activeShelfItems, cloudTracks, currentPlayingSong, loadCloudTracks, playFrom, togglePlay]
  );

  const handlePlayCurrent = useCallback(
    () => handlePlayShelfItem(activeIndexRef.current),
    [handlePlayShelfItem]
  );

  const handleOpenDetail = useCallback(() => {
    playCardSelectTick();
    setShowDetailPanel(true);
  }, []);
  const handleCloseDetail = useCallback(() => {
    playTactileTick({ type: "snap" });
    setShowDetailPanel(false);
  }, []);

  const handleClose = useCallback(() => {
    playTactileTick({ type: "snap" });
    if (onClose) onClose();
    else closePanel("shelf3D");
  }, [onClose, closePanel]);

  // 列表开着时翻到云端歌单，停稳后再取曲目
  const pendingCloudId =
    showDetailPanel && currentItem?.cloudId && !cloudTracks[currentItem.cloudId]
      ? currentItem.cloudId
      : null;
  useEffect(() => {
    if (!pendingCloudId) return;
    const timer = setTimeout(() => void loadCloudTracks(pendingCloudId), 250);
    return () => clearTimeout(timer);
  }, [pendingCloudId, loadCloudTracks]);

  // WebGL Pointer Events: capture keeps drags coherent outside the canvas; HUD is a sibling
  // above the canvas and is also explicitly excluded if event routing changes in the future.
  const handlePointerDown = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    const target = event.target as HTMLElement;
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      target.closest(".shelf-hud-interactive, button, input, textarea, select, [contenteditable]")
    )
      return;

    activePointerIdRef.current = event.pointerId;
    isDraggingRef.current = true;
    hasDraggedRef.current = false;
    dragVelocityRef.current = 0;
    lastDragTimeRef.current = performance.now();
    prevMouseXRef.current = event.clientX;
    mouseDownPosRef.current = { x: event.clientX, y: event.clientY };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      activePointerIdRef.current = null;
      isDraggingRef.current = false;
    }
    if (event.pointerType === "touch") event.preventDefault();
  }, []);

  const handlePointerMove = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    if (isDraggingRef.current && activePointerIdRef.current === event.pointerId) {
      const now = performance.now();
      const dtMs = Math.max(1, now - lastDragTimeRef.current);
      const deltaX = event.clientX - prevMouseXRef.current;
      const totalDistance = Math.hypot(
        event.clientX - mouseDownPosRef.current.x,
        event.clientY - mouseDownPosRef.current.y
      );
      if (totalDistance > 6) hasDraggedRef.current = true;
      const deltaScroll = -deltaX * 0.0075;
      const instantVelocity = (deltaScroll * 1000) / dtMs;
      dragVelocityRef.current = dragVelocityRef.current * 0.6 + instantVelocity * 0.4;
      lastDragTimeRef.current = now;
      prevMouseXRef.current = event.clientX;
      targetScrollRef.current = Math.max(
        -DRAG_OVERSCROLL,
        Math.min(
          shelfItemsRef.current.length - 1 + DRAG_OVERSCROLL,
          targetScrollRef.current + deltaScroll
        )
      );
      if (hasDraggedRef.current && event.pointerType === "touch") event.preventDefault();
    }

    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const nx = (event.clientX - rect.left) / rect.width - 0.5;
      const ny = (event.clientY - rect.top) / rect.height - 0.5;
      mouseParallaxRef.current.targetX = nx;
      mouseParallaxRef.current.targetY = -ny;
    }
  }, []);

  const finishPointer = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>, cancelled: boolean) => {
      if (activePointerIdRef.current !== event.pointerId) return;
      const canvas = event.currentTarget;
      const wasDragged = hasDraggedRef.current;
      isDraggingRef.current = false;
      activePointerIdRef.current = null;
      if (canvas.hasPointerCapture(event.pointerId)) {
        try {
          canvas.releasePointerCapture(event.pointerId);
        } catch {
          // Pointer cancellation may release capture before this handler runs.
        }
      }

      if (wasDragged) {
        const fling = cancelled ? 0 : Math.max(-2.5, Math.min(2.5, dragVelocityRef.current * 0.12));
        scrollTo(targetScrollRef.current + fling);
        dragVelocityRef.current = 0;
        hasDraggedRef.current = false;
        return;
      }
      if (cancelled || !cameraRef.current || !cardsGroupRef.current) return;

      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const mx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const my = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(mx, my), cameraRef.current);
      const meshes = cardSlotsRef.current.map((slot) => slot.mesh);
      const intersects = raycaster.intersectObjects(
        meshes.filter((mesh) => mesh.visible),
        false
      );
      if (intersects.length === 0) return;

      const hitMesh = intersects[0].object as THREE.Mesh;
      const slotIndex = hitMesh.userData?.slotIndex;
      if (slotIndex == null) return;
      const slotRelOffset = slotIndex - HALF_WINDOW;
      const scrollPos = currentScrollRef.current;
      const centerVirtualIndex = clampIndex(
        Math.round(scrollPos),
        Math.max(1, shelfItemsRef.current.length)
      );
      const fractionalOffset = slotRelOffset - (scrollPos - centerVirtualIndex);
      if (Math.abs(fractionalOffset) < 0.5) {
        const uv = intersects[0].uv;
        if (uv && uv.y < 0.24) void handlePlayCurrent();
        else handleOpenDetail();
      } else {
        scrollTo(centerVirtualIndex + slotRelOffset);
        playCardSelectTick();
      }
    },
    [handlePlayCurrent, handleOpenDetail, scrollTo]
  );

  const handlePointerUp = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      finishPointer(event, false);
    },
    [finishPointer]
  );

  const handlePointerCancel = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      finishPointer(event, true);
    },
    [finishPointer]
  );

  const fallbackSwipeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startIndex: number;
    moved: boolean;
    captured: boolean;
  } | null>(null);
  const suppressFallbackClickRef = useRef(false);
  const fallbackClickResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleFallbackPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    const target = event.target as HTMLElement;
    const button = target.closest("button");
    const buttonLabel = button?.getAttribute("aria-label") || "";
    if (
      target.closest(".shelf-hud-interactive") ||
      buttonLabel === "上一首" ||
      buttonLabel === "下一首" ||
      button?.textContent?.includes("播放当前曲目")
    )
      return;

    fallbackSwipeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startIndex: activeIndexRef.current,
      moved: false,
      captured: false,
    };
  }, []);

  const handleFallbackPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const swipe = fallbackSwipeRef.current;
    if (!swipe || swipe.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - swipe.startX;
    const deltaY = event.clientY - swipe.startY;
    if (Math.abs(deltaX) > 8 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) {
      swipe.moved = true;
      event.preventDefault();
      if (!swipe.captured) {
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
          swipe.captured = true;
        } catch {
          // Keep tracking while events remain inside the fallback stage.
        }
      }
    }
  }, []);

  const finishFallbackPointer = useCallback(
    (event: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
      const swipe = fallbackSwipeRef.current;
      if (!swipe || swipe.pointerId !== event.pointerId) return;
      fallbackSwipeRef.current = null;
      if (swipe.captured && event.currentTarget.hasPointerCapture(event.pointerId)) {
        try {
          event.currentTarget.releasePointerCapture(event.pointerId);
        } catch {
          // The browser may have already released capture after pointercancel.
        }
      }
      const distance = event.clientX - swipe.startX;
      if (cancelled || !swipe.moved || Math.abs(distance) < 24) return;
      suppressFallbackClickRef.current = true;
      if (fallbackClickResetTimerRef.current) clearTimeout(fallbackClickResetTimerRef.current);
      fallbackClickResetTimerRef.current = setTimeout(() => {
        suppressFallbackClickRef.current = false;
        fallbackClickResetTimerRef.current = null;
      }, 500);
      const width = Math.max(1, event.currentTarget.clientWidth);
      const steps = Math.max(1, Math.round(Math.abs(distance) / Math.max(48, width * 0.12)));
      selectFallbackIndex(swipe.startIndex + (distance < 0 ? steps : -steps));
    },
    [selectFallbackIndex]
  );

  const handleFallbackPointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      finishFallbackPointer(event, false);
    },
    [finishFallbackPointer]
  );

  const handleFallbackPointerCancel = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      finishFallbackPointer(event, true);
    },
    [finishFallbackPointer]
  );

  const handleFallbackClickCapture = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if (!suppressFallbackClickRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    suppressFallbackClickRef.current = false;
    if (fallbackClickResetTimerRef.current) {
      clearTimeout(fallbackClickResetTimerRef.current);
      fallbackClickResetTimerRef.current = null;
    }
  }, []);

  const wheelRef = useRef({ total: 0, time: 0 });
  const handleWheel = useCallback(
    (event: React.WheelEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest(".shelf-hud-interactive, .custom-scrollbar")) return;
      const wheel = wheelRef.current;
      if (event.timeStamp - wheel.time > 200) wheel.total = 0;
      wheel.time = event.timeStamp;
      wheel.total += event.deltaY || event.deltaX;
      if (Math.abs(wheel.total) < WHEEL_STEP) return;
      step(Math.sign(wheel.total));
      wheel.total = 0;
    },
    [step]
  );

  useEffect(
    () => () => {
      if (fallbackClickResetTimerRef.current) {
        clearTimeout(fallbackClickResetTimerRef.current);
        fallbackClickResetTimerRef.current = null;
      }
    },
    []
  );

  // 列表开着时 Esc 只收列表。右侧把手也在监听 Esc 关闭整个唱片架，所以要在捕获阶段先拦下
  useEffect(() => {
    if (!isOpen || !showDetailPanel) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      handleCloseDetail();
    };
    window.addEventListener("keydown", handleEscape, true);
    return () => window.removeEventListener("keydown", handleEscape, true);
  }, [isOpen, showDetailPanel, handleCloseDetail]);

  // 键盘快捷键监听
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target?.isContentEditable || target?.closest("input, textarea, select")) return;
      // 焦点在按钮上时，空格和回车留给按钮自己
      const onControl = Boolean(target?.closest("button, a, [role='button'], [role='combobox']"));

      if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        step(-1);
      } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        step(1);
      } else if (e.code === "Space" && !onControl) {
        e.preventDefault();
        void handlePlayCurrent();
      } else if (e.key.toLowerCase() === "m") {
        e.preventDefault();
        toggleDisplayMode();
      } else if (e.key.toLowerCase() === "d" || (e.key === "Enter" && !onControl)) {
        e.preventDefault();
        handleOpenDetail();
      } else if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, step, handlePlayCurrent, toggleDisplayMode, handleOpenDetail, handleClose]);

  if (!isOpen) return null;

  // 单曲分类下，列表就是这一类的全部歌曲
  const browseName = BROWSE_OPTIONS.find((option) => option.type === browseType)?.name ?? "";
  const isPlaylistView = browseType === "playlists";
  const cloudState = currentItem?.cloudId ? cloudTracks[currentItem.cloudId] : undefined;
  const panelSongs = !isPlaylistView
    ? activeShelfItems.flatMap((item) => item.songs)
    : Array.isArray(cloudState)
      ? cloudState
      : (currentItem?.songs ?? []);
  const panelStatus = !currentItem?.cloudId
    ? "ready"
    : cloudState === "error"
      ? "error"
      : cloudState
        ? "ready"
        : "loading";
  const isCurrentPlaying =
    isAudioPlaying &&
    Boolean(currentItem?.song) &&
    currentPlayingSong?.id === currentItem?.song?.id;

  return (
    <div
      ref={containerRef}
      className={`fixed inset-0 z-50 flex h-[100dvh] min-h-0 w-full select-none flex-col justify-between overflow-hidden ${transparentBg ? "pointer-events-none bg-transparent" : "bg-surface-base"} ${className}`}
      style={{
        paddingTop: "max(env(safe-area-inset-top), 8px)",
        paddingRight: "max(env(safe-area-inset-right), 8px)",
        paddingBottom: "max(env(safe-area-inset-bottom), 8px)",
        paddingLeft: "max(env(safe-area-inset-left), 8px)",
      }}
      onWheel={handleWheel}
    >
      {/* 3D WebGL Canvas */}
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 z-10 h-full w-full touch-none ${webglStatus === "ready" ? "pointer-events-auto cursor-grab active:cursor-grabbing" : "pointer-events-none opacity-0"}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      />

      {webglStatus !== "ready" && currentItem && (
        <div
          className="absolute inset-0 z-10 flex items-center justify-center overflow-y-auto px-2 pt-16 pb-20 sm:px-6"
          onPointerDown={handleFallbackPointerDown}
          onPointerMove={handleFallbackPointerMove}
          onPointerUp={handleFallbackPointerUp}
          onPointerCancel={handleFallbackPointerCancel}
          onClickCapture={handleFallbackClickCapture}
          style={{ touchAction: "pan-y" }}
        >
          <div className="w-full max-w-6xl">
            <Shelf3DStaticFallback
              items={activeShelfItems.map(({ id, title, subtitle, covers }) => ({
                id,
                title,
                subtitle,
                cover: covers[0] ?? "",
              }))}
              activeIndex={activeIndex}
              onSelect={selectFallbackIndex}
              onPlay={(index) => {
                selectFallbackIndex(index);
                void handlePlayShelfItem(index);
              }}
              onPrevious={() => step(-1)}
              onNext={() => step(1)}
            />
          </div>
        </div>
      )}

      <Shelf3DToolbar
        displayMode={displayMode}
        browseType={browseType}
        query={searchQuery}
        onToggleMode={toggleDisplayMode}
        onBrowseTypeChange={handleBrowseTypeChange}
        onQueryChange={handleQueryChange}
        onClose={handleClose}
      />

      {!currentItem && (
        <p
          role="status"
          className="pointer-events-none absolute inset-x-4 top-1/2 z-20 -translate-y-1/2 text-center text-subhead text-fg-tertiary"
        >
          {getShelfEmptyText(browseType, searchQuery)}
        </p>
      )}

      {showDetailPanel && (
        <Shelf3DTrackPanel
          key={isPlaylistView ? currentItem?.id : browseType}
          title={isPlaylistView ? (currentItem?.title ?? browseName) : browseName}
          songs={panelSongs}
          status={panelStatus}
          currentSongId={currentPlayingSong?.id}
          isPlaying={isAudioPlaying}
          sidePanel={layout.sidePanel}
          width={layout.panelWidth}
          top={layout.headerHeight}
          isFavorite={isFavorite}
          onToggleFavorite={toggleFavorite}
          onPlay={(songs, start) => {
            playCardSelectTick();
            playFrom(songs, start);
          }}
          onShuffle={(songs) => {
            playCardSelectTick();
            const shuffled = shuffleSongs(songs);
            playFrom(shuffled, shuffled[0]);
          }}
          onEnqueue={(songs) => {
            playCardSelectTick();
            songs.forEach((song) => addToQueue(song));
            toast.success(`已加入队列：${songs.length} 首`);
          }}
          onRetry={() => {
            if (currentItem?.cloudId) void loadCloudTracks(currentItem.cloudId);
          }}
          onClose={handleCloseDetail}
        />
      )}

      {currentItem && (
        <footer
          className={`shelf-hud-interactive relative z-20 flex w-full items-center justify-center self-start transition-[padding] duration-300 ${
            layout.compact ? "gap-4" : "flex-col gap-3 pb-2"
          }`}
          style={{ paddingRight: layout.offsetX * 2 }}
        >
          <div
            className={`min-w-0 ${layout.compact ? "max-w-[45%]" : "w-full max-w-xl px-4 text-center"}`}
            aria-live="polite"
          >
            <h3 className="truncate text-title font-semibold text-fg">{currentItem.title}</h3>
            <p className="truncate text-body text-fg-tertiary">{currentItem.subtitle}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="ghost"
              className="h-11 w-11"
              aria-label="上一张"
              title="上一张（←）"
              disabled={activeIndex === 0}
              onClick={() => step(-1)}
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <Button
              variant="primary"
              className="h-11 px-5"
              icon={
                isCurrentPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current" />
                )
              }
              onClick={() => void handlePlayCurrent()}
            >
              {isCurrentPlaying ? "暂停" : "播放"}
            </Button>
            <Button
              className="h-11 px-4"
              aria-pressed={showDetailPanel}
              icon={<ListMusic className="h-4 w-4" />}
              onClick={showDetailPanel ? handleCloseDetail : handleOpenDetail}
            >
              曲目
            </Button>
            <Button
              variant="ghost"
              className="h-11 w-11"
              aria-label="下一张"
              title="下一张（→）"
              disabled={activeIndex >= activeShelfItems.length - 1}
              onClick={() => step(1)}
            >
              <ChevronRight className="h-5 w-5" />
            </Button>
          </div>
        </footer>
      )}
    </div>
  );
};

export default Shelf3DView;
