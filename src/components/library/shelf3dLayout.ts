/** 唱片架相机的垂直视角 */
export const SHELF_FOV = 48;
/** 选中那张所在的深度 */
export const SHELF_FRONT_Z = 1.15;

const SIDE_PANEL_WIDTH = 400;
const MAX_FRONT_SIZE = 520;

export interface ShelfLayout {
  phone: boolean;
  /** 矮窗口（如手机横屏）：标题和按钮排成一行 */
  compact: boolean;
  headerHeight: number;
  footerHeight: number;
  /** 曲目列表停在右侧；否则从底部升起 */
  sidePanel: boolean;
  panelWidth: number;
  /** 相机离原点的距离：由选中那张该占多少像素反推，窗口再小也不会撑满 */
  distance: number;
  /** 选中那张的边长（像素） */
  frontSize: number;
  /** 画面整体左移 / 上移的像素，让选中那张落在剩余空间正中 */
  offsetX: number;
  offsetY: number;
}

/** card：选中那张在场景里的宽高（已乘缩放） */
export function computeShelfLayout(
  width: number,
  height: number,
  detailOpen: boolean,
  card: { width: number; height: number }
): ShelfLayout {
  const phone = width < 640;
  const compact = height < 560;
  const headerHeight = width < 768 ? 112 : 72;
  const footerHeight = compact ? 72 : 148;
  const sidePanel = width >= 1024;
  const panelWidth = sidePanel ? SIDE_PANEL_WIDTH : width;
  const reserved = sidePanel && detailOpen ? panelWidth : 0;

  const freeHeight = Math.max(80, height - headerHeight - footerHeight);
  const freeWidth = width - reserved;
  const pixelsPerUnit = Math.min(
    (freeHeight * 0.8) / card.height,
    (freeWidth * (phone ? 0.78 : 0.46)) / card.width,
    MAX_FRONT_SIZE / card.height
  );
  const halfTan = Math.tan((SHELF_FOV * Math.PI) / 360);

  return {
    phone,
    compact,
    headerHeight,
    footerHeight,
    sidePanel,
    panelWidth,
    distance: height / (2 * halfTan * pixelsPerUnit) + SHELF_FRONT_Z,
    frontSize: card.height * pixelsPerUnit,
    offsetX: reserved / 2,
    offsetY: (footerHeight - headerHeight) / 2,
  };
}
