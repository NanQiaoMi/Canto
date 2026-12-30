/* eslint-disable @typescript-eslint/no-explicit-any */
export interface EffectContext {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  /** 设备像素比：离屏先画好的图按它定大小 */
  dpr?: number;
  data: Uint8Array;
  params: any;
  time: number;
  musicTime: number;
  /** 离上一帧该走几步，见 pace.ts；不给就是一步 */
  steps?: number;

  refs: {
    particles: { current: any[] };
    nebulaStars: { current: any[] };
    spectrumStars: { current: any[] };
    matrixDrops: { current: number[] };
    smoothBass: { current: number };
    smoothMid: { current: number };
    smoothTreble: { current: number };
    bokeh: { current: any[] };
    shockwaves: { current: any[] };
  };

  theme: {
    primary: number;
    secondary: number;
    accent: number;
  };
  utils: {
    getThemeBaseHue: () => number;
  };
}
