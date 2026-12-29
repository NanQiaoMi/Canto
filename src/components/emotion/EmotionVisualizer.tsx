"use client";

import React, { useEffect, useEffectEvent, useImperativeHandle, useRef, useState } from "react";
import { formatArtist } from "@/components/paper/SideSheet";
import { useAreaNames } from "@/lib/emotion/areaNames";
import {
  areaCentre,
  coveredShare,
  keepInside,
  MOOD_AREAS,
  neighbour,
  panBy,
  placeCovers,
  seedOf,
  toScreen,
  toWorld,
  WHOLE_MAP,
  zoomAt,
  type MapView,
  type Spot,
} from "@/lib/emotion/moodMap";
import { cancelRaf, requestRaf } from "@/lib/perf/rafScheduler";
import { inkPalette } from "@/lib/theme/coverInk";
import { useEmotionStore } from "@/store/emotionStore";
import type { EmotionPoint } from "@/types/emotion";
import { createCoverThumbs } from "./coverThumbs";
import styles from "./EmotionMatrix.module.css";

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

export type MapTool = "look" | "circle" | "line";

export interface MapHandle {
  zoomBy: (factor: number) => void;
  showAll: () => void;
}

interface EmotionVisualizerProps {
  handleRef?: React.Ref<MapHandle>;
  tool: MapTool;
  /** 挑出来的歌，按顺序；空的就是没挑 */
  picked: string[];
  /** 挑出来的歌要不要标上第几首 */
  isNumbered: boolean;
  /** 画过的圈或线，留在图上 */
  trail: { spots: Spot[]; isClosed: boolean } | null;
  playingId?: string;
  /** 正在给这首歌挪位置 */
  placingId: string | null;
  onPick: (point: EmotionPoint) => void;
  onMenu: (event: React.MouseEvent, point: EmotionPoint) => void;
  onArea: (areaId: string) => void;
  onEmpty: () => void;
  onDraw: (spots: Spot[]) => void;
  onPlace: (id: string, spot: Spot) => void;
}

/** 走这么远才算拖动，和全站的手势一样 */
const DRAG_PX = 8;
/** 大字被盖住这么多就认不出来了 */
const COVERED = 0.35;
const WAYS: Record<string, Spot> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: -1 },
};

type Colors = (name: string, alpha?: number) => string;
interface Placed extends Spot {
  point: EmotionPoint;
}
interface NameBox extends Spot {
  id: string;
  width: number;
  height: number;
  /** 压在封面上的名牌，比封面先被点到 */
  isTag: boolean;
}
interface Drag {
  start: Spot;
  last: Spot;
  isMoved: boolean;
  /** 两指张合：两根手指的距离 */
  pinch: number | null;
}

/** 没有封面的歌：按歌名定颜色的一张方片，印第一个字 */
function drawTile(
  ctx: CanvasRenderingContext2D,
  point: EmotionPoint,
  x: number,
  y: number,
  side: number
) {
  const { field } = inkPalette({ vivid: 1, hue: seedOf(point.title) % 360 });
  ctx.fillStyle = `rgb(${field.join(" ")})`;
  ctx.fillRect(x, y, side, side);
  ctx.fillStyle = "#191715";
  ctx.font = `900 ${side * 0.5}px ${getComputedStyle(ctx.canvas).fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(Array.from(point.title.trim())[0] ?? "", x + side / 2, y + side / 2 + side * 0.03);
}

/** 情感地图：每首歌一张小封面，叠住的先画成点，放大就露出来 */
const EmotionVisualizer: React.FC<EmotionVisualizerProps> = (props) => {
  const { handleRef, tool, picked, isNumbered, trail, playingId, placingId } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const points = useEmotionStore((state) => state.points);
  const viewMode = useEmotionStore((state) => state.viewMode);
  const searchResults = useEmotionStore((state) => state.searchResults);
  const nameOf = useAreaNames();

  const viewRef = useRef<MapView>(WHOLE_MAP);
  const redrawRef = useRef<() => void>(() => undefined);
  /** 这一帧画在哪里，点击时照着找 */
  const shownRef = useRef<{ covers: Placed[]; dots: Placed[]; side: number }>({
    covers: [],
    dots: [],
    side: 44,
  });
  const namesRef = useRef<NameBox[]>([]);
  const fingersRef = useRef(new Map<number, Spot>());
  const dragRef = useRef<Drag | null>(null);
  const pathRef = useRef<Spot[]>([]);
  const ghostRef = useRef<Spot | null>(null);

  const [hovered, setHovered] = useState<Placed | null>(null);
  const [cursor, setCursor] = useState<EmotionPoint | null>(null);
  const [isGrabbing, setIsGrabbing] = useState(false);

  const sizeOf = (canvas: HTMLCanvasElement) => ({
    width: canvas.clientWidth,
    height: canvas.clientHeight,
  });

  const paint = useEffectEvent(
    (canvas: HTMLCanvasElement, thumbs: ReturnType<typeof createCoverThumbs>) => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const size = sizeOf(canvas);
      const { width, height } = size;
      const view = viewRef.current;
      const ratio = window.devicePixelRatio || 1;
      const css = getComputedStyle(canvas);
      const color: Colors = (name, alpha = 1) =>
        `rgb(${css.getPropertyValue(name).trim()} / ${alpha})`;
      const at = (spot: Spot) => toScreen(spot, view, size);
      const isHeat = viewMode === "heatmap";

      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // 分成九片的细线和大字的名字
      const topLeft = at({ x: -1, y: 1 });
      const bottomRight = at({ x: 1, y: -1 });
      ctx.strokeStyle = color("--c-ink", 0.16);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const line of [-1 / 3, 1 / 3]) {
        const { x, y } = at({ x: line, y: line });
        ctx.moveTo(x, topLeft.y);
        ctx.lineTo(x, bottomRight.y);
        ctx.moveTo(topLeft.x, y);
        ctx.lineTo(bottomRight.x, y);
      }
      ctx.stroke();

      if (isHeat) {
        const columns = Math.ceil(width / DOT_GAP);
        const rows = Math.ceil(height / DOT_GAP);
        ctx.fillStyle = color("--c-spot");
        measureDensity(points.map(at), columns, rows).forEach((value, index) => {
          if (value < 0.02) return;
          ctx.beginPath();
          ctx.arc(
            ((index % columns) + 0.5) * DOT_GAP,
            (Math.floor(index / columns) + 0.5) * DOT_GAP,
            Math.sqrt(value) * DOT_GAP * 0.62,
            0,
            Math.PI * 2
          );
          ctx.fill();
        });
      }

      // 谁露出封面：正在放的、挑出来的、搜到的先占位置
      const side = (width < 600 ? 34 : 44) * Math.min(2, 1 + (view.zoom - 1) * 0.12);
      const order = new Map(picked.map((id, index) => [id, index]));
      const found = new Set(searchResults);
      const rank = (point: EmotionPoint) =>
        point.id === placingId || point.id === cursor?.id
          ? -3
          : point.id === playingId
            ? -2.5
            : order.has(point.id)
              ? -2 + order.get(point.id)! / 1e6
              : found.has(point.id)
                ? -1
                : (seedOf(point.id) % 1000) / 1000;
      const spots: Placed[] = points
        .map((point) => ({
          point,
          rank: rank(point),
          ...at(point.id === placingId && ghostRef.current ? ghostRef.current : point),
        }))
        .sort((a, b) => a.rank - b.rank);
      const winners = placeCovers(spots, side + 4);
      const isSeen = ({ x, y }: Spot) =>
        x > -side && y > -side && x < width + side && y < height + side;
      const isMarked = ({ point: { id } }: Placed) =>
        order.has(id) || found.has(id) || id === playingId || id === placingId || id === cursor?.id;
      const isPicking = order.size > 0 || found.size > 0 || placingId !== null;
      const seen = spots.filter((spot) => isSeen(spot) && (!isHeat || isMarked(spot)));
      const covers = seen.filter((spot) => winners.has(spot));
      const dots = seen.filter((spot) => !winners.has(spot));
      shownRef.current = { covers, dots, side };

      const cell = (bottomRight.x - topLeft.x) / 3;
      const letter = Math.min(120, Math.max(24, cell * 0.24));
      ctx.font = `900 ${letter}px ${css.fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = color("--c-ink", isHeat ? 1 : 0.13);
      const names = MOOD_AREAS.map((area): NameBox => {
        const { x, y } = at(areaCentre(area));
        const name = nameOf(area);
        const wide = Math.min(cell * 0.94, ctx.measureText(name).width);
        const box = {
          id: area.id,
          x: x - wide / 2,
          y: y - letter / 2,
          width: wide,
          height: letter,
          isTag: false,
        };
        // 大字被封面盖住了就不写，改在这一片左上角放小名牌。窄屏太挤，下面的九宫格已经写着
        const isTag = cell > 150 && coveredShare(box, covers, side) > COVERED;
        if (!isTag) ctx.fillText(name, x, y, cell * 0.94);
        return { ...box, isTag };
      });

      // 圈和线：留在图上的，和正在画的
      const drawing = pathRef.current;
      const shape = drawing.length > 1 ? { spots: drawing, isClosed: tool === "circle" } : trail;
      if (shape && shape.spots.length > 1) {
        ctx.beginPath();
        shape.spots.forEach((spot, index) => {
          const { x, y } = at(spot);
          if (index === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        if (shape.isClosed) {
          ctx.closePath();
          ctx.fillStyle = color("--c-spot", 0.1);
          ctx.fill();
        }
        ctx.strokeStyle = color("--c-spot");
        ctx.lineWidth = shape.isClosed ? 2 : 4;
        ctx.stroke();
      }

      for (const spot of dots) {
        const isOn = isMarked(spot);
        ctx.beginPath();
        ctx.arc(spot.x, spot.y, isOn ? 5 : 2.5, 0, Math.PI * 2);
        ctx.fillStyle = isOn ? color("--c-spot") : color("--c-ink", isPicking ? 0.2 : 0.5);
        ctx.fill();
      }
      // 占先的画在最上面，名牌再压在封面上
      for (const spot of [...covers].reverse()) {
        const { point } = spot;
        const isOn = isMarked(spot);
        const [x, y] = [spot.x - side / 2, spot.y - side / 2];
        ctx.globalAlpha = isPicking && !isOn ? 0.22 : 1;
        const thumb = thumbs.get(point.cover);
        if (thumb) ctx.drawImage(thumb, x, y, side, side);
        else drawTile(ctx, point, x, y, side);
        ctx.globalAlpha = 1;
        if (isOn) {
          const isStrong =
            point.id === playingId || point.id === placingId || point.id === cursor?.id;
          ctx.strokeStyle = color(isStrong ? "--c-ink" : "--c-spot");
          ctx.lineWidth = isStrong ? 4 : 3;
          ctx.strokeRect(x - 1, y - 1, side + 2, side + 2);
        }
        const place = order.get(point.id);
        if (isNumbered && place !== undefined) {
          const text = String(place + 1);
          ctx.font = `700 13px ${css.fontFamily}`;
          const wide = Math.max(18, ctx.measureText(text).width + 8);
          ctx.fillStyle = color("--c-ink");
          ctx.fillRect(x - 3, y - 3, wide, 18);
          ctx.fillStyle = color("--c-paper");
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(text, x - 3 + wide / 2, y + 7);
        }
      }

      ctx.font = `700 15px ${css.fontFamily}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      namesRef.current = names.map((box, index) => {
        if (!box.isTag) return box;
        const area = MOOD_AREAS[index];
        const centre = areaCentre(area);
        const { x, y } = at({ x: centre.x - 1 / 3, y: centre.y + 1 / 3 });
        const name = nameOf(area);
        const wide = ctx.measureText(name).width + 14;
        ctx.fillStyle = color("--c-ink");
        ctx.fillRect(x, y, wide, 24);
        ctx.fillStyle = color("--c-paper");
        ctx.fillText(name, x + 7, y + 13);
        return { id: area.id, x, y, width: wide, height: 24, isTag: true };
      });
    }
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const box = canvas?.parentElement;
    if (!canvas || !box) return;
    let frame = 0;
    // 画面是静止的：数据、选择、视野、尺寸或昼夜变了才重画一次
    const schedule = () => {
      frame ||= requestRaf(() => {
        frame = 0;
        paint(canvas, thumbs);
      });
    };
    const thumbs = createCoverThumbs(schedule);
    redrawRef.current = schedule;
    const fit = () => {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(box.clientWidth * ratio);
      canvas.height = Math.round(box.clientHeight * ratio);
      schedule();
    };
    const resize = new ResizeObserver(fit);
    resize.observe(box);
    fit();
    // 昼夜和封面取色都写在 html 上
    const ink = new MutationObserver(schedule);
    ink.observe(document.documentElement, { attributes: true });
    // 滚轮要拦下页面自己的缩放，只能这样挂
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const spot = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const step = event.deltaMode === 1 ? event.deltaY * 30 : event.deltaY;
      const factor = Math.exp(-Math.max(-240, Math.min(240, step)) * 0.002);
      viewRef.current = zoomAt(viewRef.current, factor, spot, sizeOf(canvas));
      setHovered(null);
      schedule();
    };
    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      resize.disconnect();
      ink.disconnect();
      canvas.removeEventListener("wheel", handleWheel);
      thumbs.dispose();
      if (frame) cancelRaf(frame);
    };
  }, []);

  useEffect(() => {
    if (!placingId) ghostRef.current = null;
    redrawRef.current();
  });

  const setView = (view: MapView) => {
    viewRef.current = view;
    setHovered(null);
    redrawRef.current();
  };
  const zoomBy = (factor: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const size = sizeOf(canvas);
    setView(zoomAt(viewRef.current, factor, { x: size.width / 2, y: size.height / 2 }, size));
  };
  useImperativeHandle(handleRef, () => ({ zoomBy, showAll: () => setView(WHOLE_MAP) }));

  /** 指着哪一首：先看封面，再看点 */
  const hit = ({ x, y }: Spot): Placed | null => {
    const { covers, dots, side } = shownRef.current;
    const cover = covers.find(
      (spot) => Math.abs(spot.x - x) <= side / 2 && Math.abs(spot.y - y) <= side / 2
    );
    if (cover) return cover;
    let best: Placed | null = null;
    let bestAway = 14;
    for (const dot of dots) {
      const away = Math.hypot(dot.x - x, dot.y - y);
      if (away < bestAway) [best, bestAway] = [dot, away];
    }
    return best;
  };

  const spotOf = (event: React.PointerEvent | React.MouseEvent): Spot => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const worldOf = (spot: Spot) => toWorld(spot, viewRef.current, sizeOf(canvasRef.current!));

  const handleDown = (event: React.PointerEvent) => {
    if (event.button !== 0) return;
    const spot = spotOf(event);
    const fingers = fingersRef.current;
    fingers.set(event.pointerId, spot);
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setCursor(null);
    setHovered(null);
    if (fingers.size === 2) {
      // 第二根手指下来就是放大，画了一半的不要
      const [a, b] = [...fingers.values()];
      const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      pathRef.current = [];
      ghostRef.current = null;
      dragRef.current = {
        start: middle,
        last: middle,
        isMoved: true,
        pinch: Math.hypot(a.x - b.x, a.y - b.y),
      };
    } else if (fingers.size === 1) {
      dragRef.current = { start: spot, last: spot, isMoved: false, pinch: null };
      if (tool !== "look" && !placingId) pathRef.current = [worldOf(spot)];
    }
  };

  const handleMove = (event: React.PointerEvent) => {
    const spot = spotOf(event);
    const fingers = fingersRef.current;
    const drag = dragRef.current;
    if (!fingers.has(event.pointerId) || !drag) {
      if (event.pointerType === "mouse") {
        const next = hit(spot);
        if (next?.point.id !== hovered?.point.id) setHovered(next);
      }
      return;
    }
    fingers.set(event.pointerId, spot);
    const size = sizeOf(canvasRef.current!);
    if (drag.pinch !== null) {
      const [a, b] = [...fingers.values()];
      if (!b) return;
      const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const apart = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const moved = panBy(viewRef.current, middle.x - drag.last.x, middle.y - drag.last.y, size);
      viewRef.current = zoomAt(moved, apart / drag.pinch, middle, size);
      drag.last = middle;
      drag.pinch = apart;
      redrawRef.current();
      return;
    }
    if (!drag.isMoved && Math.hypot(spot.x - drag.start.x, spot.y - drag.start.y) < DRAG_PX) return;
    if (!drag.isMoved) {
      drag.isMoved = true;
      setIsGrabbing(true);
    }
    if (placingId) {
      ghostRef.current = worldOf(spot);
    } else if (tool === "look") {
      viewRef.current = panBy(viewRef.current, spot.x - drag.last.x, spot.y - drag.last.y, size);
    } else if (Math.hypot(spot.x - drag.last.x, spot.y - drag.last.y) < 3) {
      return;
    } else {
      pathRef.current.push(worldOf(spot));
    }
    drag.last = spot;
    redrawRef.current();
  };

  const handleUp = (event: React.PointerEvent) => {
    const fingers = fingersRef.current;
    if (!fingers.delete(event.pointerId)) return;
    const drag = dragRef.current;
    if (fingers.size > 0) return;
    dragRef.current = null;
    setIsGrabbing(false);
    const path = pathRef.current;
    pathRef.current = [];
    redrawRef.current();
    if (!drag || drag.pinch !== null || event.type === "pointercancel") {
      ghostRef.current = null;
      return;
    }
    const spot = spotOf(event);
    if (placingId) return props.onPlace(placingId, worldOf(spot));
    if (drag.isMoved) {
      if (tool !== "look" && path.length > 2) props.onDraw(path);
      return;
    }
    const name = namesRef.current.find(
      ({ x, y, width, height }) =>
        spot.x >= x && spot.x <= x + width && spot.y >= y && spot.y <= y + height
    );
    const target = name?.isTag ? null : hit(spot);
    if (target) props.onPick(target.point);
    else if (name && tool === "look") props.onArea(name.id);
    else props.onEmpty();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const way = WAYS[event.key];
    const placing = points.find(({ id }) => id === placingId);
    if (way && placing) {
      const from = ghostRef.current ?? placing;
      const inside = (value: number) => Math.max(-1, Math.min(1, value));
      ghostRef.current = { x: inside(from.x + way.x * 0.05), y: inside(from.y + way.y * 0.05) };
      redrawRef.current();
    } else if (way) {
      const from = cursor ?? points.find(({ id }) => id === playingId) ?? viewRef.current;
      const next = neighbour(from, way, points);
      if (next) {
        setCursor(next);
        // 走到边上时地图跟过去
        const size = sizeOf(canvasRef.current!);
        const { x, y } = toScreen(next, viewRef.current, size);
        if (x < 40 || y < 40 || x > size.width - 40 || y > size.height - 40) {
          setView(keepInside({ ...viewRef.current, x: next.x, y: next.y }));
        }
      }
    } else if (event.key === "Enter" && placing) {
      props.onPlace(placing.id, ghostRef.current ?? placing);
    } else if (event.key === "Enter" && cursor) {
      props.onPick(cursor);
    } else if (event.key === "+" || event.key === "=") {
      zoomBy(1.4);
    } else if (event.key === "-") {
      zoomBy(1 / 1.4);
    } else if (event.key === "0") {
      setView(WHOLE_MAP);
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  };

  const said = cursor && `${cursor.title}，${formatArtist(cursor.artist)}`;
  return (
    <div className={styles.map}>
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="application"
        aria-label="情感地图。方向键走到旁边一首，回车播放，加减号放大缩小"
        data-song-menu={tool === "look" && !placingId ? "" : undefined}
        data-cursor={
          placingId || tool !== "look"
            ? "draw"
            : hovered
              ? "point"
              : isGrabbing
                ? "grab"
                : undefined
        }
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        onPointerLeave={() => setHovered(null)}
        onBlur={() => setCursor(null)}
        onKeyDown={handleKeyDown}
        onContextMenu={(event) => {
          const target = cursor ?? hit(spotOf(event))?.point;
          if (target) props.onMenu(event, target);
          else event.preventDefault();
        }}
      />
      <div aria-hidden="true" className={styles.sides}>
        <span>有劲</span>
        <span>安静</span>
        <span>低沉</span>
        <span>明亮</span>
      </div>
      {hovered && !isGrabbing && (
        <div
          className={styles.tip}
          style={{
            left: `clamp(0px, ${hovered.x}px, 100% - 240px)`,
            top: hovered.y > 110 ? hovered.y - 84 : hovered.y + 34,
          }}
        >
          <b>{hovered.point.title}</b>
          <span>{formatArtist(hovered.point.artist)}</span>
        </div>
      )}
      <p role="status" className="sr-only">
        {said}
      </p>
    </div>
  );
};

export default EmotionVisualizer;
