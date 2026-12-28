import React, { useEffect, useRef, useState } from "react";
import { useEmotionStore } from "@/store/emotionStore";
import { getEmotionSnapshot } from "@/store/actions/emotionActions";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { formatArtist } from "@/components/paper/SideSheet";
import type { EmotionPoint } from "@/types/emotion";
import { getEmotionSourceLabel } from "@/lib/emotion/localEmotionEstimator";
import { cancelRaf, requestRaf } from "@/lib/perf/rafScheduler";

/** 四周留白，窄屏上少留一点 */
const getPadding = (width: number) => Math.min(80, width * 0.1);

/** 网点的间距；密的地方点大，疏的地方点小 */
const DOT_GAP = 16;
const BLUR = [0.06, 0.12, 0.2, 0.24, 0.2, 0.12, 0.06];

/** 把每首歌落到格子里再抹匀，得到每个网点有多密（0–1） */
function measureDensity(spots: { x: number; y: number }[], columns: number, rows: number) {
  let grid = new Float32Array(columns * rows);
  for (const spot of spots) {
    const column = Math.floor(spot.x / DOT_GAP);
    const row = Math.floor(spot.y / DOT_GAP);
    if (column >= 0 && column < columns && row >= 0 && row < rows) grid[row * columns + column]++;
  }
  for (const [stepX, stepY] of [
    [1, 0],
    [0, 1],
    [1, 0],
    [0, 1],
  ]) {
    const next = new Float32Array(grid.length);
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        let sum = 0;
        BLUR.forEach((weight, index) => {
          const x = column + (index - 3) * stepX;
          const y = row + (index - 3) * stepY;
          if (x >= 0 && x < columns && y >= 0 && y < rows) sum += grid[y * columns + x] * weight;
        });
        next[row * columns + column] = sum;
      }
    }
    grid = next;
  }
  const peak = grid.reduce((max, value) => Math.max(max, value), 0);
  return peak > 0 ? grid.map((value) => value / peak) : grid;
}

const EmotionVisualizer: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDraggingRef = useRef(false);
  const startPosRef = useRef({ x: 0, y: 0 });
  const [hoveredPoint, setHoveredPoint] = useState<EmotionPoint | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [canvasMetrics, setCanvasMetrics] = useState({ width: 0, height: 0, clientWidth: 0 });

  const audioPlaySong = useAudioStore((state) => state.playSong);
  const audioCurrentSong = usePlayerStore((state) => state.currentSong);
  const songs = usePlaylistStore(selectSongs);
  const points = useEmotionStore((state) => state.points);
  const selectedIds = useEmotionStore((state) => state.selectedIds);
  const setHoveredPointId = useEmotionStore((state) => state.setHoveredPointId);

  const getPixelPos = (p: { x: number; y: number }, w: number, h: number) => {
    const innerW = w - getPadding(w) * 2;
    const innerH = h - getPadding(w) * 2;
    return {
      x: getPadding(w) + (p.x * 0.5 + 0.5) * innerW,
      y: getPadding(w) + (-p.y * 0.5 + 0.5) * innerH,
    };
  };

  const canvasToWorld = (cx: number, cy: number, w: number, h: number) => {
    const innerW = w - getPadding(w) * 2;
    const innerH = h - getPadding(w) * 2;
    const wx = ((cx - getPadding(w)) / innerW - 0.5) * 2;
    const wy = -(((cy - getPadding(w)) / innerH - 0.5) * 2);
    return { x: wx, y: wy };
  };

  const setDraggingState = (dragging: boolean) => {
    isDraggingRef.current = dragging;
    setIsDragging(dragging);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let frame = 0;
    // 画面是静止的：只有数据、选择、尺寸或昼夜变了才重画一次
    const schedule = () => {
      if (!frame) frame = requestRaf(draw);
    };

    const handleResize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const width = parent.clientWidth;
      const height = parent.clientHeight;
      canvas.width = width * window.devicePixelRatio;
      canvas.height = height * window.devicePixelRatio;
      setCanvasMetrics({ width, height, clientWidth: width });
      schedule();
    };

    const draw = () => {
      frame = 0;
      const { points, viewMode, selectionMode, lassoPath, marqueeRect, ...state } =
        getEmotionSnapshot();
      const width = canvas.width / window.devicePixelRatio;
      const height = canvas.height / window.devicePixelRatio;
      const style = getComputedStyle(canvas);
      const color = (name: string, alpha = 1) =>
        `rgb(${style.getPropertyValue(name).trim()} / ${alpha})`;
      const dot = (x: number, y: number, radius: number) => {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
      };

      ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // 中间一横一竖
      ctx.strokeStyle = color("--c-ink", 0.3);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(width / 2, 32);
      ctx.lineTo(width / 2, height - 32);
      ctx.moveTo(getPadding(width) * 0.75, height / 2);
      ctx.lineTo(width - getPadding(width) * 0.75, height / 2);
      ctx.stroke();

      if (viewMode === "heatmap") {
        const columns = Math.ceil(width / DOT_GAP);
        const rows = Math.ceil(height / DOT_GAP);
        const density = measureDensity(
          points.filter((p) => p.isTagged).map((p) => getPixelPos(p, width, height)),
          columns,
          rows
        );
        ctx.fillStyle = color("--c-spot");
        density.forEach((value, index) => {
          if (value < 0.02) return;
          const x = ((index % columns) + 0.5) * DOT_GAP;
          const y = (Math.floor(index / columns) + 0.5) * DOT_GAP;
          dot(x, y, Math.sqrt(value) * DOT_GAP * 0.62);
          ctx.fill();
        });
      }

      // 选中的几首离得近就连起来
      const selected = points.filter((p) => state.selectedIds.includes(p.id));
      ctx.strokeStyle = color("--c-ink", 0.3);
      ctx.beginPath();
      selected.forEach((a, index) => {
        const from = getPixelPos(a, width, height);
        for (const b of selected.slice(index + 1)) {
          const to = getPixelPos(b, width, height);
          if (Math.hypot(from.x - to.x, from.y - to.y) >= 200) continue;
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(to.x, to.y);
        }
      });
      ctx.stroke();

      for (const p of points) {
        const raw = getPixelPos(p, width, height);
        // 同一个位置的歌错开一点点，免得叠成一个；按编号算，每次都一样
        const seed = p.id.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
        const x = raw.x + Math.sin(seed * 1.23) * 3;
        const y = raw.y + Math.cos(seed * 4.56) * 3;
        const isCurrent = audioCurrentSong?.id === p.id;
        const isSelected = state.selectedIds.includes(p.id);
        const isFound = state.searchResults.includes(p.id);
        const isHovered = state.hoveredPointId === p.id;
        const isMarked = isCurrent || isSelected || isFound;
        // 看疏密时只留要紧的几个点
        if (viewMode === "heatmap" && !isMarked && !isHovered) continue;

        dot(x, y, (isMarked ? 7 : p.isTagged ? 3.5 : 2) * (isHovered ? 1.5 : 1));
        ctx.fillStyle =
          viewMode === "heatmap"
            ? color("--c-ink")
            : isMarked
              ? color("--c-spot")
              : color("--c-ink", isHovered ? 1 : p.isTagged ? 0.6 : 0.3);
        ctx.fill();
        if (isCurrent || isSelected) {
          dot(x, y, 13);
          ctx.strokeStyle = color("--c-ink");
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // 圈选和框选的痕迹
      ctx.strokeStyle = color("--c-ink");
      ctx.fillStyle = color("--c-ink", 0.06);
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      if (selectionMode === "lasso" && lassoPath.length > 1) {
        ctx.beginPath();
        ctx.moveTo(lassoPath[0].x, lassoPath[0].y);
        lassoPath.forEach((p) => ctx.lineTo(p.x, p.y));
        ctx.fill();
        ctx.stroke();
      }
      if (selectionMode === "marquee" && marqueeRect) {
        const { x1, y1, x2, y2 } = marqueeRect;
        ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
        ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
      }
      ctx.setLineDash([]);
    };

    const ro = new ResizeObserver(handleResize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    handleResize();
    const unsubscribe = useEmotionStore.subscribe(schedule);
    // 昼夜和封面取色都写在 html 上
    const inkObserver = new MutationObserver(schedule);
    inkObserver.observe(document.documentElement, { attributes: true });
    return () => {
      ro.disconnect();
      inkObserver.disconnect();
      unsubscribe();
      if (frame) cancelRaf(frame);
    };
  }, [audioCurrentSong]);

  const handleMouseDown = (e: React.MouseEvent) => {
    const { selectionMode, setLassoPath, setMarqueeRect, clearSelection } = getEmotionSnapshot();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    setDraggingState(true);
    startPosRef.current = { x, y };

    if (selectionMode === "lasso") setLassoPath([{ x, y }]);
    else if (selectionMode === "marquee") setMarqueeRect({ x1: x, y1: y, x2: x, y2: y });
    else if (selectionMode === "none" && !hoveredPoint) clearSelection();
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const {
      points,
      selectionMode,
      lassoPath,
      setLassoPath,
      setMarqueeRect,
      setHoveredPointId,
      brushRadius,
      setSelectedIds,
    } = getEmotionSnapshot();

    if (isDraggingRef.current) {
      if (selectionMode === "lasso") {
        setLassoPath([...lassoPath, { x, y }]);
      } else if (selectionMode === "marquee") {
        setMarqueeRect({ x1: startPosRef.current.x, y1: startPosRef.current.y, x2: x, y2: y });
      } else if (selectionMode === "brush") {
        const width = canvas.width / window.devicePixelRatio;
        const height = canvas.height / window.devicePixelRatio;
        const worldPos = canvasToWorld(x, y, width, height);
        const radiusInWorld = (brushRadius / (width - getPadding(width) * 2)) * 2;

        const newSelected = points
          .filter((p) => {
            const dist = Math.sqrt((p.x - worldPos.x) ** 2 + (p.y - worldPos.y) ** 2);
            return dist < radiusInWorld;
          })
          .map((p) => p.id);

        setSelectedIds((prev) =>
          Array.from(new Set([...(Array.isArray(prev) ? prev : []), ...newSelected]))
        );
      }
    } else {
      // Hover detection
      const width = canvas.width / window.devicePixelRatio;
      const height = canvas.height / window.devicePixelRatio;
      let minD = 20;
      let near: EmotionPoint | null = null;
      for (const p of points) {
        const pos = getPixelPos(p, width, height);
        const d = Math.sqrt((x - pos.x) ** 2 + (y - pos.y) ** 2);
        if (d < minD) {
          minD = d;
          near = p;
        }
      }
      setHoveredPoint(near);
      setHoveredPointId(near?.id || null);
    }
  };

  const handleMouseUp = () => {
    setDraggingState(false);
    const {
      selectionMode,
      marqueeRect,
      lassoPath,
      points,
      setSelectedIds,
      setMarqueeRect,
      setLassoPath,
    } = getEmotionSnapshot();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = canvas.width / window.devicePixelRatio;
    const height = canvas.height / window.devicePixelRatio;

    if (selectionMode === "marquee" && marqueeRect) {
      const xMin = Math.min(marqueeRect.x1, marqueeRect.x2);
      const xMax = Math.max(marqueeRect.x1, marqueeRect.x2);
      const yMin = Math.min(marqueeRect.y1, marqueeRect.y2);
      const yMax = Math.max(marqueeRect.y1, marqueeRect.y2);

      const ids = points
        .filter((p) => {
          const pos = getPixelPos(p, width, height);
          return pos.x >= xMin && pos.x <= xMax && pos.y >= yMin && pos.y <= yMax;
        })
        .map((p) => p.id);
      setSelectedIds(ids);
      setMarqueeRect(null);
    } else if (selectionMode === "lasso" && lassoPath.length > 2) {
      const ids = points
        .filter((p) => {
          const pos = getPixelPos(p, width, height);
          let inside = false;
          for (let i = 0, j = lassoPath.length - 1; i < lassoPath.length; j = i++) {
            if (
              lassoPath[i].y > pos.y !== lassoPath[j].y > pos.y &&
              pos.x <
                ((lassoPath[j].x - lassoPath[i].x) * (pos.y - lassoPath[i].y)) /
                  (lassoPath[j].y - lassoPath[i].y) +
                  lassoPath[i].x
            ) {
              inside = !inside;
            }
          }
          return inside;
        })
        .map((p) => p.id);
      setSelectedIds(ids);
      setLassoPath([]);
    } else if (selectionMode === "none" && hoveredPoint) {
      const song = songs.find((s) => s.id === hoveredPoint.id);
      if (song) audioPlaySong(song);
    }
  };

  const selectedPoint =
    selectedIds.length === 1 ? points.find((p) => p.id === selectedIds[0]) : undefined;
  const shownPoint = isDragging ? null : hoveredPoint || selectedPoint;

  return (
    <div className="absolute inset-0 overflow-hidden">
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          setDraggingState(false);
          setHoveredPoint(null);
          setHoveredPointId(null);
        }}
        className={`h-full w-full ${hoveredPoint ? "cursor-pointer" : "cursor-crosshair"}`}
      />
      <div aria-hidden="true" className="pointer-events-none text-body font-bold">
        <span className="absolute left-1/2 top-1 -translate-x-1/2">有劲</span>
        <span className="absolute bottom-1 left-1/2 -translate-x-1/2">安静</span>
        <span className="absolute left-0 top-1/2 -translate-y-1/2 [writing-mode:vertical-rl]">
          低沉
        </span>
        <span className="absolute right-0 top-1/2 -translate-y-1/2 [writing-mode:vertical-rl]">
          明亮
        </span>
      </div>
      {shownPoint &&
        (() => {
          const { width, height, clientWidth } = canvasMetrics;
          const spot = getPixelPos(shownPoint, width, height);
          return (
            <div
              className="pointer-events-none absolute z-10 flex w-[280px] max-w-full items-start gap-3 border-2 border-ink bg-sheet p-3"
              style={{
                left: Math.max(0, Math.min(spot.x + 24, clientWidth - 284)),
                top: Math.max(0, Math.min(spot.y - 40, height - 150)),
              }}
            >
              <span className="relative h-12 w-12 shrink-0 overflow-hidden bg-paper">
                <CoverImage
                  src={shownPoint.cover}
                  alt=""
                  size="sm"
                  sizes="48px"
                  className="object-cover"
                />
              </span>
              <div className="min-w-0 flex-1">
                <b className="block truncate">{shownPoint.title}</b>
                <span className="block truncate text-body text-soft">
                  {formatArtist(shownPoint.artist)}
                </span>
                {shownPoint.description && (
                  <p className="mt-1 line-clamp-3 text-body">{shownPoint.description}</p>
                )}
                <span className="mt-1 block text-body text-soft">
                  {shownPoint.x >= 0 ? "明亮" : "低沉"}，{shownPoint.y >= 0 ? "有劲" : "安静"}，
                  {getEmotionSourceLabel(shownPoint.source)}
                </span>
              </div>
            </div>
          );
        })()}
    </div>
  );
};

export default EmotionVisualizer;
