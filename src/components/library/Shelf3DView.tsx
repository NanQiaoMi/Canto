/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useEffect, useLayoutEffect, useRef, useState, useCallback, useMemo } from "react";
import * as THREE from "three";
import { ChevronLeft, ChevronRight, ListMusic, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/base";
import { getAudioContext } from "@/hooks/useAudioPlayer";
import { useViewportSize } from "@/hooks/useViewportSize";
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
import { useThemeStore } from "@/store/themeStore";
import styles from "./Shelf3D.module.css";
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
import {
  createShadowFade,
  createSleeveStore,
  createVinyl,
  createVinylSheenTexture,
  sampleSleeveField,
} from "./shelf3dSleeves";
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

/** 封套边长 2，黑胶半径和滑出的距离 */
const SLEEVE = 2;
const VINYL_RADIUS = 0.95;
const VINYL_REACH = 0.9;
const FRONT_SCALE = 1.24;
/** 选中那张连同滑出的黑胶在场景里的大小（含放大） */
const FRONT_CARD = {
  width: (SLEEVE / 2 + VINYL_REACH + VINYL_RADIUS) * FRONT_SCALE,
  height: SLEEVE * FRONT_SCALE,
};
/** 地面高度：选中那张的中心正好在原点 */
const FLOOR_Y = -FRONT_SCALE - 0.03;
/** 播放时黑胶的转速（弧度 / 秒） */
const VINYL_SPIN = 1.2;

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
  const togglePlay = useAudioStore((state) => state.togglePlaybackIntent);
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
  const isDynamicTheme = useThemeStore((state) => state.isDynamicTheme);
  const isDynamicThemeRef = useRef(isDynamicTheme);
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    isAudioPlayingRef.current = isAudioPlaying;
    currentPlayingSongRef.current = currentPlayingSong;
  }, [isAudioPlaying, currentPlayingSong]);

  useEffect(() => {
    displayModeRef.current = displayMode;
    isDynamicThemeRef.current = isDynamicTheme;
  }, [displayMode, isDynamicTheme]);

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

  const spinningRef = useRef(false);
  useEffect(() => {
    const cloudSongs = currentItem?.cloudId ? cloudTracks[currentItem.cloudId] : undefined;
    const songs = Array.isArray(cloudSongs) ? cloudSongs : (currentItem?.songs ?? []);
    spinningRef.current =
      isAudioPlaying && songs.some((song) => song.id === currentPlayingSong?.id);
  }, [currentItem, cloudTracks, isAudioPlaying, currentPlayingSong]);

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
  const animFrameRef = useRef<number | null>(null);
  const [webglStatus, setWebglStatus] = useState<"ready" | "unavailable" | "lost">("ready");
  const [rendererGeneration, setRendererGeneration] = useState(0);

  // Virtualized Card Meshes
  interface CardSlot {
    mesh: THREE.Mesh;
    reflection: THREE.Mesh;
    front: THREE.MeshBasicMaterial;
    edge: THREE.MeshBasicMaterial;
    mirror: THREE.MeshBasicMaterial;
    item: ShelfItem | null;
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
    const disposables: { dispose(): void }[] = [];
    let slots: CardSlot[] = [];
    let frameRequestId: number | null = null;
    let animationRunning = false;
    let effectActive = true;
    let contextLost = false;
    let lastFrameTime: number | null = null;
    let lowEnvelope = 0;
    let audioWasValid = false;
    let qualityTier = 0;
    let pixelRatio = 0;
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
      disposables.forEach((resource) => resource.dispose());
      renderer?.dispose();
      if (sceneRef.current === scene) sceneRef.current = null;
      if (cameraRef.current === camera) cameraRef.current = null;
      if (rendererRef.current === renderer) rendererRef.current = null;
      if (cardsGroupRef.current && scene?.children.includes(cardsGroupRef.current)) {
        cardsGroupRef.current = null;
      }
      cardSlotsRef.current = [];
    };

    const pixelRatioCaps = [1.75, 1.35, 1.0];
    const applyQuality = (nextTier: number) => {
      qualityTier = Math.max(0, Math.min(2, nextTier));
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

    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = reducedMotionQuery.matches;

    try {
      const width = Math.max(1, container.clientWidth || window.innerWidth);
      const height = Math.max(1, container.clientHeight || window.innerHeight);

      // 尺寸只在窗口变化时量一次，每帧去读会逼浏览器重新排版
      const viewSize = { width, height };

      const sceneInstance = new THREE.Scene();
      scene = sceneInstance;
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
      rendererRef.current = rendererInstance;

      const cardsGroup = new THREE.Group();
      cardsGroupRef.current = cardsGroup;
      sceneInstance.add(cardsGroup);

      // 影子是整组唱片沿地面翻过来的一份（印成黑色、往下淡出），位置和姿态跟本体完全一致
      const mirrorGroup = new THREE.Group();
      mirrorGroup.scale.y = -1;
      mirrorGroup.position.y = FLOOR_Y * 2;
      sceneInstance.add(mirrorGroup);

      const track = <T extends { dispose(): void }>(resource: T): T => {
        disposables.push(resource);
        return resource;
      };
      const anisotropy = Math.min(8, rendererInstance.capabilities.getMaxAnisotropy());
      let paintedItem: ShelfItem | null = null;
      const sleeves = track(
        createSleeveStore(anisotropy, (item) => {
          // 当前这张的封面刚到：黑胶片心和背景色跟着重取
          if (paintedItem?.id === item.id) paintedItem = null;
        })
      );
      const sleeveGeo = track(new THREE.BoxGeometry(SLEEVE, SLEEVE, 0.04));
      const mirrorGeo = track(new THREE.PlaneGeometry(SLEEVE, SLEEVE));
      mirrorGeo.translate(0, 0, 0.02);
      const fadeTexture = track(createShadowFade(0.3));

      slots = [];
      for (let i = 0; i < SHELF_MAX_RENDER; i += 1) {
        const front = track(new THREE.MeshBasicMaterial());
        const edge = track(new THREE.MeshBasicMaterial());
        // 写深度：前面那张的影子要挡住后面的，不能互相透出来
        const mirror = track(
          new THREE.MeshBasicMaterial({ transparent: true, alphaMap: fadeTexture })
        );
        const mesh = new THREE.Mesh(sleeveGeo, [edge, edge, edge, edge, front, edge]);
        mesh.userData = { slotIndex: i };
        const reflection = new THREE.Mesh(mirrorGeo, mirror);
        cardsGroup.add(mesh);
        mirrorGroup.add(reflection);
        slots.push({ mesh, reflection, front, edge, mirror, item: null });
      }

      const vinyl = createVinyl(anisotropy);
      track(vinyl.texture);
      const vinylGeo = track(new THREE.CircleGeometry(VINYL_RADIUS, 96));
      const vinylMat = track(new THREE.MeshBasicMaterial({ map: vinyl.texture }));
      const vinylMesh = new THREE.Mesh(vinylGeo, vinylMat);
      const sheenMat = track(
        new THREE.MeshBasicMaterial({
          map: track(createVinylSheenTexture()),
          transparent: true,
          depthWrite: false,
        })
      );
      const sheenMesh = new THREE.Mesh(vinylGeo, sheenMat);
      sheenMesh.position.z = 0.002;
      vinylMesh.add(sheenMesh);
      let vinylOut = 0;
      let spinSpeed = 0;
      cardSlotsRef.current = slots;
      targetModeBlendRef.current = displayModeRef.current === "side" ? 1 : 0;
      applyQuality(qualityTier);

      lastDetentStepRef.current = Math.round(currentScrollRef.current);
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
              slowFpsDurationMs = 0;
              applyQuality(qualityTier + 1);
            } else if (fastFpsDurationMs >= 10_000 && qualityTier > 0) {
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
        const dynamicBankRoll = Math.max(-0.05, Math.min(0.05, scrollVelocity * 0.005));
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
        cameraInstance.setViewOffset(
          viewSize.width,
          viewSize.height,
          viewSprings[1].position,
          viewSprings[2].position,
          viewSize.width,
          viewSize.height
        );

        let audioIsValid = false;
        let lowTarget = 0;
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
              audioIsValid = true;
            }
          } catch {
            audioIsValid = false;
          }
        }
        if (!audioIsValid) {
          lowTarget = 0;
          lowEnvelope = approachEnvelope(lowEnvelope, 0, dtMs, 80, 300);
          audioWasValid = false;
        } else {
          const attackMs = audioWasValid ? 80 : 400;
          lowEnvelope = approachEnvelope(lowEnvelope, lowTarget, dtMs, attackMs, 300);
          audioWasValid = true;
        }

        // 停稳后黑胶才滑出来，快速翻动时不会一路进进出出
        const settled = Math.abs(scrollPos - centerVirtualIndex) < 0.12;
        vinylOut += ((settled ? 1 : 0) - vinylOut) * (1 - Math.exp(-dt * 7));
        const spinTarget = spinningRef.current && !reducedMotionRef.current ? VINYL_SPIN : 0;
        spinSpeed += (spinTarget - spinSpeed) * (1 - Math.exp(-dt * 2.5));
        vinyl.texture.rotation -= spinSpeed * dt;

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
              slot.reflection.visible = false;
              continue;
            }
            const isSlotActive = slotRelOffset === 0;
            if (slot.item !== item) {
              const texture = sleeves.get(item);
              if (slot.front.map !== texture) {
                // 只有第一次挂贴图要重编材质，之后换图不用
                if (!slot.front.map) {
                  slot.front.needsUpdate = true;
                  slot.mirror.needsUpdate = true;
                }
                slot.front.map = texture;
                slot.mirror.map = texture;
              }
              slot.item = item;
              textureCacheNeedsTrim = true;
            }
            // 片心和背景色停稳再取，连续翻动时不做无用功
            if (isSlotActive && settled && paintedItem !== item && slot.front.map) {
              paintedItem = item;
              const sleeve = slot.front.map as THREE.CanvasTexture;
              const field = sampleSleeveField(item);
              vinyl.paint(sleeve, field);
              // 只改唱片架自己的色带；关掉「动态主题」时用全站的固定色
              if (isDynamicThemeRef.current) container.style.setProperty("--c-field", field);
              else container.style.removeProperty("--c-field");
            }

            const sign = Math.sign(fractionalOffset);
            const nearOffset = Math.min(absOffset, 1.0);
            const farOffset = Math.max(0, absOffset - 1.0);
            const stageX = sign * (nearOffset * 2.55 + farOffset * 1.15);
            const stageZ = 1.15 - nearOffset * 0.85 - farOffset * 0.65;
            const stageRotY = -Math.atan2(stageX, 4.0 - stageZ) * 1.25 + dynamicYawLead;
            const stageRotX = parallax.y * 0.08;
            const stageRotZ = -parallax.x * 0.02 + dynamicBankRoll;
            const centerOvershoot = Math.max(0, 1.0 - absOffset * 2.0);
            const stageScale =
              FRONT_SCALE -
              nearOffset * 0.28 -
              farOffset * 0.05 +
              centerOvershoot * lowEnvelope * 0.02;

            const sideStepX =
              sign < 0 ? nearOffset * 2.05 + farOffset * 0.6 : nearOffset * 2.35 + farOffset * 0.72;
            const sideX = sign * sideStepX;
            const sideZ = 1.2 - nearOffset * 0.55 - farOffset * 0.4;
            const flipProgress = Math.max(-1.0, Math.min(1.0, fractionalOffset / 0.85));
            const smoothFlip = Math.sign(flipProgress) * Math.pow(Math.abs(flipProgress), 0.75);
            const sideRotY = -smoothFlip * THREE.MathUtils.degToRad(55) + dynamicYawLead * 0.6;
            const sideRotX = 0.03 + parallax.y * 0.07;
            const sideRotZ = -parallax.x * 0.015 + dynamicBankRoll * 0.6;

            const reach = isSlotActive ? vinylOut * (1 - Math.min(1, absOffset * 2)) : 0;
            // 黑胶滑出后整体往左让半步，封套加唱片仍然居中
            const recenter = (-(VINYL_REACH + VINYL_RADIUS - SLEEVE / 2) / 2) * stageScale * reach;
            slot.mesh.position.set(
              THREE.MathUtils.lerp(stageX, sideX, modeBlend) + recenter,
              FLOOR_Y + 0.03 + (stageScale * SLEEVE) / 2,
              THREE.MathUtils.lerp(stageZ, sideZ, modeBlend)
            );
            slot.mesh.rotation.set(
              THREE.MathUtils.lerp(stageRotX, sideRotX, modeBlend),
              THREE.MathUtils.lerp(stageRotY, sideRotY, modeBlend),
              THREE.MathUtils.lerp(stageRotZ, sideRotZ, modeBlend)
            );
            slot.mesh.scale.setScalar(stageScale);
            slot.reflection.position.copy(slot.mesh.position);
            slot.reflection.rotation.copy(slot.mesh.rotation);
            slot.reflection.scale.copy(slot.mesh.scale);
            // 近的先画，远处的影子被它挡住
            slot.reflection.renderOrder = absOffset;

            // 封套不透明，靠明暗拉开远近；选中那张保持原色
            const shade = Math.max(0.5, 1 - nearOffset * 0.14 - farOffset * 0.08);
            const linearShade = Math.pow(shade, 2.2);
            slot.front.color.setScalar(linearShade);
            slot.mirror.color.setScalar(0);
            slot.edge.color.setScalar(linearShade * 0.55);
            slot.mesh.visible = true;
            slot.reflection.visible = true;

            if (isSlotActive) {
              if (vinylMesh.parent !== slot.mesh) {
                slot.mesh.add(vinylMesh);
              }
              vinylMesh.position.x = VINYL_REACH * reach;
            }
          }
          if (textureCacheNeedsTrim) sleeves.trim(new Set(slots.map((slot) => slot.front.map)));
        } else {
          slots.forEach((slot) => {
            slot.mesh.visible = false;
            slot.reflection.visible = false;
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
          audioWasValid = false;
        }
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
        viewSize.width = nextWidth;
        viewSize.height = nextHeight;
        releasePointerOnResize();
        cameraInstance.aspect = nextWidth / nextHeight;
        cameraInstance.updateProjectionMatrix();
        rendererInstance.setSize(nextWidth, nextHeight, false);
        applyQuality(qualityTier);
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
        if (currentPlayingSong?.id === cur.song.id) togglePlay();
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
        handleOpenDetail();
      } else {
        scrollTo(centerVirtualIndex + slotRelOffset);
        playCardSelectTick();
      }
    },
    [handleOpenDetail, scrollTo]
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
      className={`paper fixed inset-0 z-50 flex h-[100dvh] min-h-0 w-full select-none flex-col justify-between overflow-hidden ${transparentBg ? "pointer-events-none bg-transparent" : "bg-surface-base"} ${className}`}
      style={{
        paddingTop: "max(env(safe-area-inset-top), 8px)",
        paddingRight: "max(env(safe-area-inset-right), 8px)",
        paddingBottom: "max(env(safe-area-inset-bottom), 8px)",
        paddingLeft: "max(env(safe-area-inset-left), 8px)",
      }}
      onWheel={handleWheel}
    >
      {!transparentBg && currentItem && (
        <div
          aria-hidden="true"
          className={styles.band}
          style={{
            left: `calc(50% - ${layout.offsetX}px)`,
            top: `calc(50% - ${layout.offsetY}px)`,
            height: layout.frontSize * 0.78,
          }}
        />
      )}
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
          className="absolute inset-x-0 z-10"
          onPointerDown={handleFallbackPointerDown}
          onPointerMove={handleFallbackPointerMove}
          onPointerUp={handleFallbackPointerUp}
          onPointerCancel={handleFallbackPointerCancel}
          onClickCapture={handleFallbackClickCapture}
          style={{
            touchAction: "pan-y",
            top: layout.headerHeight,
            bottom: layout.footerHeight,
            right: layout.offsetX * 2,
          }}
        >
          <Shelf3DStaticFallback
            items={activeShelfItems}
            activeIndex={activeIndex}
            size={layout.frontSize}
            onSelect={selectFallbackIndex}
            onOpen={handleOpenDetail}
          />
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
          className="pointer-events-none absolute inset-x-4 top-1/2 z-20 -translate-y-1/2 text-center text-title font-bold text-ink"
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
            toast.success(`${songs.length} 首歌加到了「接着放」`);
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
            <h3 className="truncate text-display font-black text-ink">{currentItem.title}</h3>
            <p className="truncate text-subhead text-ink">{currentItem.subtitle}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="ghost"
              className="h-11 w-11 !text-ink"
              aria-label="上一张"
              title="上一张（←）"
              disabled={activeIndex === 0}
              onClick={() => step(-1)}
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <Button
              variant="ghost"
              className="h-11 whitespace-nowrap bg-ink px-4 text-subhead sm:px-6 !font-bold !text-paper hover:!bg-ink/85"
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
              className="h-11 !border-2 !border-ink whitespace-nowrap px-3 text-subhead sm:px-5 !font-bold"
              aria-pressed={showDetailPanel}
              icon={<ListMusic className="h-4 w-4" />}
              onClick={showDetailPanel ? handleCloseDetail : handleOpenDetail}
            >
              曲目
            </Button>
            <Button
              variant="ghost"
              className="h-11 w-11 !text-ink"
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
