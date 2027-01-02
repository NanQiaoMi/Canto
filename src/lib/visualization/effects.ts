/** 可视化页的 14 种画面：叫什么、能调什么。名字只写在这里。 */
export const EFFECTS = [
  { id: "cinematicLyricDrift", name: "温光浮字" },
  { id: "orientalLandscape", name: "青绿千里" },
  { id: "cinematicOrientalInk", name: "千里江山" },
  { id: "cinematicSilkAurora", name: "流金丝绸" },
  { id: "spatialMesh", name: "流光幻境" },
  { id: "cyberpunkParticles", name: "粒子网" },
  { id: "organicFluid", name: "生命流体" },
  { id: "auroraWave", name: "极光幻影" },
  { id: "spectrumRing", name: "频谱奇点" },
  { id: "nebulaField", name: "星海漫游" },
  { id: "vinylGroove", name: "唱片纹" },
  { id: "cyberMatrix", name: "赛博矩阵" },
  { id: "prismPulse", name: "棱镜脉冲" },
  { id: "gravitationalField", name: "重力场" },
] as const;

export type VisualizationEffect = (typeof EFFECTS)[number]["id"];
export type NumericEffectSettings = Record<string, number>;
export type EffectSettings = Record<VisualizationEffect, NumericEffectSettings>;

export interface VisualizationPreset {
  id: string;
  name: string;
  effect: VisualizationEffect;
  settings: NumericEffectSettings;
}

export const isEffect = (id: unknown): id is VisualizationEffect =>
  EFFECTS.some((effect) => effect.id === id);

export const effectName = (id: VisualizationEffect): string =>
  EFFECTS.find((effect) => effect.id === id)?.name ?? id;

/** 往前或往后数几格，到头就绕回来 */
export function effectBeside(id: VisualizationEffect, step: number): VisualizationEffect {
  const at = EFFECTS.findIndex((effect) => effect.id === id);
  return EFFECTS[(at + step + EFFECTS.length) % EFFECTS.length].id;
}

/** 拖着调的一项。给了 unit 就显示真实的数，否则显示调到了百分之几 */
interface RangeControl {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
}
/** 从几样里选一样，存的是第几个 */
interface ChoiceControl {
  key: string;
  label: string;
  choices: readonly string[];
}
export type EffectControl = RangeControl | ChoiceControl;

const range = (
  key: string,
  label: string,
  min: number,
  max: number,
  step = 0.1,
  unit?: string
): RangeControl => ({ key, label, min, max, step, unit });
const choice = (key: string, label: string, choices: readonly string[]): ChoiceControl => ({
  key,
  label,
  choices,
});

/**
 * 只列真的会改变画面的项（effectControls.test.ts 会逐项画两遍来比）。
 * 有些旧参数画面根本没读，存档里还留着，但不摆出来。
 */
export const EFFECT_CONTROLS: Readonly<Record<VisualizationEffect, readonly EffectControl[]>> = {
  cinematicLyricDrift: [
    choice("fontStyle", "字体", ["行楷", "楷书", "钢笔仿宋", "圆体"]),
    choice("colorScheme", "纸色", ["暖阳米纸", "牛皮手帖", "青灰信纸", "樱粉手账", "夜航靛纸"]),
    range("heroFontSize", "字有多大", 36, 72, 2),
    range("shimmerFeather", "字边的光", 20, 100, 5),
    range("fluidSpeed", "动得多快", 0.2, 2),
    range("ambientGlowIntensity", "光有多亮", 0.2, 1.5),
    range("filmGrain", "纸的颗粒", 0, 0.5, 0.02),
    range("vignetteStrength", "四角多暗", 0, 1, 0.05),
  ],
  orientalLandscape: [
    range("mountainBreath", "山的起伏", 0.2, 2.5),
    range("waterRipple", "水面波纹", 0, 2.5),
    range("goldGlow", "金光多亮", 0.2, 2.5),
    range("filmVignette", "四角多暗", 0, 1, 0.05),
  ],
  cinematicOrientalInk: [
    choice("colorScheme", "颜色", ["青绿", "水墨", "暮霞"]),
    choice("showPoetry", "题诗", ["不要", "写上"]),
    range("particleCount", "金粉多少", 100, 900, 50),
    range("inkFlowSpeed", "水流快慢", 0.2, 3),
    range("filmVignette", "四角多暗", 0, 1, 0.05),
  ],
  cinematicSilkAurora: [
    range("silkCount", "丝绸层数", 3, 8, 1, "层"),
    range("flowSpeed", "流动快慢", 0.2, 2.5),
    range("glowIntensity", "丝线多亮", 0.5, 2.2),
    range("bokehDensity", "光斑多少", 0.3, 1.5),
    range("firefliesCount", "萤火多少", 10, 50, 5),
    range("godRaysIntensity", "光束多亮", 0, 2),
    range("spatialDepth", "前后拉开", 0.5, 2.5),
    range("anamorphicFlare", "横向眩光", 0, 2.5),
  ],
  spatialMesh: [
    // 柔化是画布外面的滤镜，超过 80 不再变（makeCanvasStyle）
    range("blurIntensity", "柔化多少", 10, 80, 5),
    range("speed", "流动快慢", 0.1, 3),
    range("colorIntensity", "颜色多浓", 0.1, 2),
  ],
  cyberpunkParticles: [
    range("particleSize", "星点大小", 0.5, 6, 0.2),
    range("speed", "转动快慢", 0.2, 4),
    range("pulseSpeed", "光点快慢", 0.2, 3),
    range("glowIntensity", "光带多亮", 0.1, 3),
  ],
  organicFluid: [
    range("complexity", "线条多少", 0.1, 3),
    range("speed", "流动快慢", 0.1, 3),
    range("colorShift", "颜色偏向", 0.05, 1, 0.05),
  ],
  auroraWave: [
    range("speed", "流动快慢", 0.1, 3),
    range("colorIntensity", "颜色多浓", 0.2, 2),
    range("flareAmount", "眩光多亮", 0, 3),
    range("hudDetail", "刻线多亮", 0, 2),
  ],
  spectrumRing: [
    choice("colorMode", "颜色", ["红金", "冰银"]),
    choice("haloStyle", "光的样子", ["光束", "星点", "宽光束"]),
    range("ringCount", "光束多少", 1, 5, 1),
    range("rotationSpeed", "转动快慢", 0.1, 3),
    range("barWidth", "频谱条宽", 1, 8, 0.5),
    range("flareAmount", "眩光多亮", 0, 3),
    range("chromaticIntensity", "红蓝错位", 0, 3),
    range("hudDetail", "字和刻线", 0, 2),
  ],
  nebulaField: [
    range("nebulaIntensity", "星云多亮", 0.2, 2),
    range("speed", "漂移快慢", 0.1, 3),
    range("depth", "离得多近", 0.5, 3),
    range("hudDetail", "刻线多亮", 0.1, 2),
  ],
  vinylGroove: [
    range("spinSpeed", "转动快慢", 0.1, 3),
    range("opticalComplexity", "光影多少", 0, 2),
    range("chromaticIntensity", "红蓝错位", 0, 3),
    range("glowAmount", "眩光多亮", 0.1, 2),
  ],
  cyberMatrix: [range("speed", "下落快慢", 0.1, 3), range("density", "字有多密", 0.2, 3)],
  prismPulse: [
    range("complexity", "棱角多少", 3, 12, 1),
    range("drift", "颜色变化", 0.1, 2),
    range("speed", "变化快慢", 0.1, 3),
  ],
  gravitationalField: [
    range("speed", "转动快慢", 0.1, 3),
    range("sensitivity", "跟音乐多紧", 0.2, 3),
    range("coreIntensity", "中心多亮", 0, 2.5),
  ],
};
