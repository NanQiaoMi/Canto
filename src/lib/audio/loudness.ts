/**
 * 一首歌听起来有多响（LUFS，国际通用的 BS.1770 量法）：按耳朵的灵敏度加权，
 * 安静的段落不算，越大越响，流行歌多在 -14 到 -7 之间。
 */

/** 每 0.4 秒量一次，前后两次重叠四分之三 */
const HOPS_PER_BLOCK = 4;
const HOP_SECONDS = 0.1;
/** 比这还轻的当作没有声音 */
const SILENCE = -70;
/** 比平均轻这么多的是安静段落，不算在内 */
const QUIET_BELOW = 10;

type Biquad = readonly [b0: number, b1: number, b2: number, a1: number, a2: number];

/** 高音提一点：耳朵对两千赫以上更敏感 */
function shelf(rate: number): Biquad {
  const k = Math.tan((Math.PI * 1681.974450955533) / rate);
  const q = k / 0.7071752369554196;
  const high = 10 ** (3.999843853973347 / 20);
  const middle = high ** 0.4996667741545416;
  const a0 = 1 + q + k * k;
  return [
    (high + middle * q + k * k) / a0,
    (2 * (k * k - high)) / a0,
    (high - middle * q + k * k) / a0,
    (2 * (k * k - 1)) / a0,
    (1 - q + k * k) / a0,
  ];
}

/** 很低的音去掉：几乎听不见，却占很多能量 */
function highPass(rate: number): Biquad {
  const k = Math.tan((Math.PI * 38.13547087602444) / rate);
  const q = k / 0.5003270373238773;
  const a0 = 1 + q + k * k;
  return [1, -2, 1, (2 * (k * k - 1)) / a0, (1 - q + k * k) / a0];
}

/** 每 0.1 秒一格，加权以后的平均能量 */
function energyOf(samples: Float32Array, rate: number): Float64Array {
  const hop = Math.round(rate * HOP_SECONDS);
  const energy = new Float64Array(Math.floor(samples.length / hop));
  const [b0, b1, b2, a1, a2] = shelf(rate);
  const [, , , c1, c2] = highPass(rate);
  let [x1, x2, y1, y2, z1, z2] = [0, 0, 0, 0, 0, 0];
  for (let i = 0, at = 0; at < energy.length; at++) {
    let sum = 0;
    for (const end = i + hop; i < end; i++) {
      const x = samples[i];
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      const z = y - 2 * y1 + y2 - c1 * z1 - c2 * z2;
      sum += z * z;
      [x2, x1] = [x1, x];
      [y2, y1] = [y1, y];
      [z2, z1] = [z1, z];
    }
    energy[at] = sum / hop;
  }
  return energy;
}

const toLufs = (energy: number) => -0.691 + 10 * Math.log10(energy);
const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** 整首歌有多响；没有声音或不到 0.4 秒是 null。单声道从两边一起放出来，按两个声道算。 */
export function measureLoudness(channels: readonly Float32Array[], rate: number): number | null {
  const used = channels.slice(0, 2);
  const energies = used.map((samples) => energyOf(samples, rate));
  const weight = used.length === 1 ? 2 : 1;
  const hops = Math.min(...energies.map((energy) => energy.length));
  const blocks: number[] = [];
  for (let at = 0; at + HOPS_PER_BLOCK <= hops; at++) {
    let sum = 0;
    for (const energy of energies)
      for (let i = at; i < at + HOPS_PER_BLOCK; i++) sum += energy[i] * weight;
    blocks.push(sum / HOPS_PER_BLOCK);
  }
  const heard = blocks.filter((energy) => toLufs(energy) > SILENCE);
  if (heard.length === 0) return null;
  const floor = toLufs(average(heard)) - QUIET_BELOW;
  return toLufs(average(heard.filter((energy) => toLufs(energy) > floor)));
}

/** 打开「每首歌差不多响」时，比它响的歌调低到这里；比它轻的不动，所以不会破音 */
export const EVEN_LOUDNESS = -14;

/** 这首歌要乘多少（0–1）。没量过的不动。 */
export function levelFor(loudness: number | null | undefined, target = EVEN_LOUDNESS): number {
  if (loudness === null || loudness === undefined || !Number.isFinite(loudness)) return 1;
  return Math.min(1, 10 ** ((target - loudness) / 20));
}
