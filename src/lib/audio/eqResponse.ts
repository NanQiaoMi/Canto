/** 均衡器的 10 个滑杆各管一个频率。存档沿用 30 段的格式，每个滑杆占其中一格，其余为 0。 */
export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;
export const EQ_SLOTS = [2, 5, 8, 11, 14, 17, 20, 23, 26, 29] as const;
export const EQ_STORED_BANDS = 30;
export const EQ_MAX_GAIN = 12;
/** 一个八度宽，相邻两段接得上又不太串 */
export const EQ_Q = Math.SQRT2;

/** 滑杆的 10 个数放进 30 格的存档 */
export function toStoredBands(gains: readonly number[]): number[] {
  const bands = new Array<number>(EQ_STORED_BANDS).fill(0);
  EQ_SLOTS.forEach((slot, i) => (bands[slot] = gains[i] ?? 0));
  return bands;
}

/** 从存档里读出滑杆的 10 个数 */
export const fromStoredBands = (bands: readonly number[]): number[] =>
  EQ_SLOTS.map((slot) => (Number.isFinite(bands[slot]) ? bands[slot] : 0));

/** 一个 peaking 滤波器在某频率上的增减（分贝），与浏览器的 BiquadFilterNode 同一套公式 */
export function peakingDb(at: number, center: number, gain: number, sampleRate: number): number {
  if (gain === 0 || center >= sampleRate / 2) return 0;
  const a = 10 ** (gain / 40);
  const w0 = (2 * Math.PI * center) / sampleRate;
  const alpha = Math.sin(w0) / (2 * EQ_Q);
  const w = (2 * Math.PI * Math.min(at, sampleRate / 2)) / sampleRate;
  // 分子分母的 a0 = 1±…、a1 = b1 = -2cos(w0)，乘上 e^{jw} 后只剩一个实部和一个虚部
  const real = 2 * Math.cos(w) - 2 * Math.cos(w0);
  const imaginary = 2 * Math.sin(w) * alpha;
  const top = real ** 2 + (imaginary * a) ** 2;
  const bottom = real ** 2 + (imaginary / a) ** 2;
  return 10 * Math.log10(top / bottom);
}

/** 整串滤波器在某频率上的增减（分贝） */
export const chainDb = (at: number, gains: readonly number[], sampleRate: number): number =>
  gains.reduce((sum, gain, i) => sum + peakingDb(at, EQ_FREQUENCIES[i], gain, sampleRate), 0);

/**
 * 相邻两段会互相带到，直接把滑杆的数写进滤波器，出来的不是那个数。
 * 反复量一遍、差多少补多少，直到每个频率都落在滑杆标的位置上。
 */
export function solveFilterGains(targets: readonly number[], sampleRate: number): number[] {
  const gains = [...targets];
  for (let round = 0; round < 60; round++) {
    let worst = 0;
    EQ_FREQUENCIES.forEach((frequency, i) => {
      if (frequency >= sampleRate / 2) return;
      const miss = targets[i] - chainDb(frequency, gains, sampleRate);
      worst = Math.max(worst, Math.abs(miss));
      gains[i] = Math.max(-36, Math.min(36, gains[i] + miss));
    });
    if (worst < 0.05) break;
  }
  return gains;
}

/** 提得最高的地方提了多少分贝；整体先降这么多，最响的地方也不会超出满格 */
export function peakBoostDb(gains: readonly number[], sampleRate: number): number {
  if (gains.every((gain) => gain === 0)) return 0;
  let peak = 0;
  for (let octave = 0; octave <= 10; octave += 1 / 12) {
    peak = Math.max(peak, chainDb(20 * 2 ** octave, gains, sampleRate));
  }
  return peak;
}
