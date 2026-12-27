/** 悬浮播放器的尺寸与定位：默认停在左下角，并始终完整留在视口内。 */
export const PILL_WIDTH = 404;
export const PILL_HEIGHT = 56;
/** 与视口边缘的最小间距。 */
export const EDGE_GAP = 12;

/** 视口再窄时，左下角的胶囊会碰到首页底部居中的「3D 歌单架」按钮，需要抬到它上方。 */
const SHELF_CLEARANCE_WIDTH = 1080;

export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export function getPillWidth(viewport: Size): number {
  return Math.max(0, Math.min(PILL_WIDTH, viewport.width - EDGE_GAP * 2));
}

export function clampPillPosition(point: Point, viewport: Size): Point {
  const maxX = viewport.width - getPillWidth(viewport) - EDGE_GAP;
  const maxY = viewport.height - PILL_HEIGHT - EDGE_GAP;
  return {
    x: Math.max(EDGE_GAP, Math.min(maxX, point.x)),
    y: Math.max(EDGE_GAP, Math.min(maxY, point.y)),
  };
}

export function getDefaultPillPosition(viewport: Size): Point {
  const bottomGap = viewport.width < SHELF_CLEARANCE_WIDTH ? 72 : 28;
  return clampPillPosition({ x: 28, y: viewport.height - PILL_HEIGHT - bottomGap }, viewport);
}
