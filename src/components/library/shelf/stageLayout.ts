/** 两边的留白，和 module.css 里 --side 的宽屏值一致 */
export const SIDE = 44;
/** 唱片圆心在封面右边这么远 */
const CENTRE_PAST_COVER = 40;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export interface StageLayout {
  /** 窄屏和矮屏：架子一行左右划，展台在架子下面 */
  isNarrow: boolean;
  spine: number;
  stage: number;
  cover: number;
  disc: number;
  /** 曲目排几列 */
  columns: 1 | 2;
}

/** 书脊、展台、封面、唱片各多大，都从窗口算 */
export function stageLayout(width: number, height: number): StageLayout {
  if (width < 1000 || height < 600) {
    const cover = Math.round(clamp(width * 0.4, 128, 200));
    return {
      isNarrow: true,
      spine: Math.round(clamp(height * 0.24, 150, 210)),
      stage: 0,
      cover,
      disc: Math.round(cover * 2.15),
      columns: 1,
    };
  }
  const stage = Math.round(Math.min(height * 0.45, width * 0.33, 560));
  const cover = stage - 72;
  const disc = Math.round(stage * 1.56);
  const text = width - SIDE * 2 - cover - CENTRE_PAST_COVER - disc / 2 - 24;
  return {
    isNarrow: false,
    spine: Math.round(clamp(height * 0.262, 190, 330)),
    stage,
    cover,
    disc,
    columns: text >= 540 ? 2 : 1,
  };
}

/** 展台上的名字占几个字宽：汉字一个，字母大约半个多 */
export const titleUnits = (title: string): number =>
  Math.max(
    1,
    [...title].reduce((sum, char) => sum + (char.codePointAt(0)! > 0x2e80 ? 1.02 : 0.62), 0)
  );
