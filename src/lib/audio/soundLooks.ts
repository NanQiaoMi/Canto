/** 六种音效。每种都是一小段自己的线路，用的时候才接上，深浅 0–1 只改参数 */
export type SoundLook = "room" | "live" | "nextDoor" | "radio" | "wide" | "tape";

export const SOUND_LOOKS: SoundLook[] = ["room", "live", "nextDoor", "radio", "wide", "tape"];

export interface LookNodes {
  input: AudioNode;
  output: AudioNode;
  setDepth: (depth: number) => void;
  stop: () => void;
}

/** 拖动时慢慢跟上，不会有「嗒」声 */
const FOLLOW_SECONDS = 0.03;

const mix = (from: number, to: number, depth: number) => from + (to - from) * depth;
/** 频率按倍数走，耳朵听着才均匀 */
const sweep = (from: number, to: number, depth: number) => from * (to / from) ** depth;

/** 第一次直接到位，之后慢慢跟上 */
function follower(context: BaseAudioContext) {
  let isFirst = true;
  return {
    set(param: AudioParam, value: number) {
      if (isFirst) param.value = value;
      else param.setTargetAtTime(value, context.currentTime, FOLLOW_SECONDS);
    },
    ready: () => void (isFirst = false),
  };
}

const gainOf = (context: BaseAudioContext, value = 1) => {
  const node = context.createGain();
  node.gain.value = value;
  return node;
};
const filterOf = (
  context: BaseAudioContext,
  type: BiquadFilterType,
  frequency: number,
  q = 0.7
) => {
  const node = context.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  return node;
};
const chain = (...nodes: AudioNode[]) =>
  nodes.reduce((from, to) => {
    from.connect(to);
    return to;
  });

/** 奇数个点，正中间正好是 0，安静时不会带出偏移 */
function curveOf(shape: (x: number) => number): Float32Array<ArrayBuffer> {
  const points = 4097;
  return Float32Array.from({ length: points }, (_, i) => shape((i / (points - 1)) * 2 - 1));
}

const KNEE = 0.8;
/** 0.8 以下原样过，往上慢慢压住，到不了 1。进来前先减半，所以到 2 倍都接得住 */
export const guardShape = (half: number): number => {
  const x = half * 2;
  const size = Math.abs(x);
  if (size <= KNEE) return x;
  return Math.sign(x) * (KNEE + (1 - KNEE) * Math.tanh((size - KNEE) / (1 - KNEE)));
};

/** 防破音：所有音效最后都过这里 */
export function buildGuard(context: BaseAudioContext): { input: AudioNode; output: AudioNode } {
  const input = gainOf(context, 0.5);
  const shaper = context.createWaveShaper();
  shaper.curve = curveOf(guardShape);
  input.connect(shaper);
  return { input, output: shaper };
}

/** 固定的随机数，同一间屋子每次听着都一样 */
function noise(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2147483648 - 1;
  };
}

interface Space {
  seconds: number;
  /** 余音降到听不见要多久 */
  fade: number;
  /** 第一下回声之前空多久 */
  gap: number;
  /** 早到的几下回声：多久以后、多响 */
  early: [number, number][];
  /** 越往后越闷，0–1 */
  dull: number;
}
const SPACES: Record<"room" | "live", Space> = {
  room: {
    seconds: 0.7,
    fade: 0.5,
    gap: 0.003,
    early: [
      [0.007, 0.9],
      [0.013, 0.7],
      [0.021, 0.55],
      [0.031, 0.4],
    ],
    dull: 0.55,
  },
  live: {
    seconds: 3,
    fade: 2.4,
    gap: 0.028,
    early: [
      [0.031, 0.5],
      [0.047, 0.45],
      [0.071, 0.35],
    ],
    dull: 0.72,
  },
};

const spaces = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();

function spaceOf(context: BaseAudioContext, name: "room" | "live"): AudioBuffer {
  const made = spaces.get(context) ?? new Map<string, AudioBuffer>();
  spaces.set(context, made);
  const old = made.get(name);
  if (old) return old;
  const { seconds, fade, gap, early, dull } = SPACES[name];
  const rate = context.sampleRate;
  const length = Math.ceil(seconds * rate);
  const buffer = context.createBuffer(2, length, rate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    const random = noise(channel ? 90217 : 31337);
    let held = 0;
    for (let i = Math.floor(gap * rate); i < length; i++) {
      const at = i / rate;
      const keep = Math.min(0.97, dull * (0.6 + at / seconds));
      held = held * keep + random() * (1 - keep);
      data[i] = held * 10 ** ((-3 * at) / fade) * Math.min(1, (seconds - at) * 20);
    }
    // 左右耳早到的回声差一点点，屋子才有宽度
    for (const [at, level] of early)
      data[Math.floor(at * (channel ? 1.09 : 1) * rate)] += level * 0.35;
  }
  made.set(name, buffer);
  return buffer;
}

function buildSpace(context: BaseAudioContext, name: "room" | "live", most: number): LookNodes {
  const input = gainOf(context);
  const output = gainOf(context);
  const dry = gainOf(context);
  const wet = gainOf(context);
  const low = filterOf(context, "highpass", name === "live" ? 140 : 90);
  const space = context.createConvolver();
  space.buffer = spaceOf(context, name);
  chain(input, dry, output);
  chain(input, low, space, wet, output);
  const follow = follower(context);
  const setDepth = (depth: number) => {
    follow.set(wet.gain, most * depth);
    follow.set(dry.gain, mix(1, name === "live" ? 0.68 : 0.72, depth));
    follow.ready();
  };
  return { input, output, setDepth, stop: () => {} };
}

/** 隔着一堵墙：只剩低音，带一点自己屋里的回响 */
function buildNextDoor(context: BaseAudioContext): LookNodes {
  const first = filterOf(context, "lowpass", 800, 0.6);
  const second = filterOf(context, "lowpass", 800, 0.6);
  const output = gainOf(context);
  const wet = gainOf(context, 0.3);
  const space = context.createConvolver();
  space.buffer = spaceOf(context, "room");
  chain(first, second, output);
  chain(second, space, wet, output);
  const follow = follower(context);
  return {
    input: first,
    output,
    setDepth: (depth) => {
      const edge = sweep(2600, 320, depth);
      follow.set(first.frequency, edge);
      follow.set(second.frequency, edge);
      follow.set(output.gain, mix(0.95, 1.15, depth));
      follow.ready();
    },
    stop: () => {},
  };
}

/** 小喇叭：低音高音都出不来，左右合成一路，有一点毛边 */
function buildRadio(context: BaseAudioContext): LookNodes {
  const input = context.createGain();
  input.channelCount = 1;
  input.channelCountMode = "explicit";
  const low = filterOf(context, "highpass", 200);
  const lower = filterOf(context, "highpass", 200);
  const box = filterOf(context, "peaking", 1500, 0.9);
  const rough = context.createWaveShaper();
  rough.curve = curveOf((x) => Math.tanh(x * 2.2) / 2.2);
  const high = filterOf(context, "lowpass", 5000);
  const higher = filterOf(context, "lowpass", 5000);
  const output = gainOf(context);
  chain(input, low, lower, box, rough, high, higher, output);
  const follow = follower(context);
  return {
    input,
    output,
    setDepth: (depth) => {
      const bottom = sweep(160, 480, depth);
      const top = sweep(6500, 2600, depth);
      follow.set(low.frequency, bottom);
      follow.set(lower.frequency, bottom);
      follow.set(high.frequency, top);
      follow.set(higher.frequency, top);
      follow.set(box.gain, mix(2, 7, depth));
      follow.set(output.gain, mix(1, 1.2, depth));
      follow.ready();
    },
    stop: () => {},
  };
}

/** 把左右不一样的那部分放大。两边一样的（人声、单声道的歌）和低音都不动 */
function buildWide(context: BaseAudioContext): LookNodes {
  const input = gainOf(context);
  const output = gainOf(context);
  const split = context.createChannelSplitter(2);
  const join = context.createChannelMerger(2);
  const fromLeft = gainOf(context, 0.5);
  const fromRight = gainOf(context, -0.5);
  const side = filterOf(context, "highpass", 180);
  const toLeft = gainOf(context, 0);
  const toRight = gainOf(context, 0);
  input.connect(output);
  input.connect(split);
  split.connect(fromLeft, 0);
  split.connect(fromRight, 1);
  fromLeft.connect(side);
  fromRight.connect(side);
  side.connect(toLeft);
  side.connect(toRight);
  toLeft.connect(join, 0, 0);
  toRight.connect(join, 0, 1);
  join.connect(output);
  const follow = follower(context);
  return {
    input,
    output,
    setDepth: (depth) => {
      const more = mix(0.3, 1.9, depth);
      follow.set(toLeft.gain, more);
      follow.set(toRight.gain, -more);
      follow.set(output.gain, mix(0.98, 0.84, depth));
      follow.ready();
    },
    stop: () => {},
  };
}

/** 走带不匀：音高慢慢飘，再带一点细抖；高音收掉一些，声音变厚 */
function buildTape(context: BaseAudioContext): LookNodes {
  const delay = context.createDelay(0.05);
  delay.delayTime.value = 0.012;
  const warm = filterOf(context, "lowshelf", 180);
  const thick = context.createWaveShaper();
  thick.curve = curveOf((x) => Math.tanh(x * 1.4) / 1.4);
  const high = filterOf(context, "lowpass", 9000);
  const output = gainOf(context);
  chain(delay, warm, thick, high, output);
  const waves = ([0.55, 6.3] as const).map((speed) => {
    const wave = context.createOscillator();
    const amount = gainOf(context, 0);
    wave.frequency.value = speed;
    chain(wave, amount);
    amount.connect(delay.delayTime);
    wave.start();
    return { wave, amount };
  });
  const follow = follower(context);
  return {
    input: delay,
    output,
    setDepth: (depth) => {
      follow.set(waves[0].amount.gain, mix(0.0003, 0.0022, depth));
      follow.set(waves[1].amount.gain, mix(0.00001, 0.00007, depth));
      follow.set(high.frequency, sweep(13000, 4500, depth));
      follow.set(warm.gain, mix(0.5, 3, depth));
      follow.set(output.gain, mix(1.05, 1.15, depth));
      follow.ready();
    },
    stop: () => waves.forEach(({ wave }) => wave.stop()),
  };
}

const BUILDERS: Record<SoundLook, (context: BaseAudioContext) => LookNodes> = {
  room: (context) => buildSpace(context, "room", 1.8),
  live: (context) => buildSpace(context, "live", 1.2),
  nextDoor: buildNextDoor,
  radio: buildRadio,
  wide: buildWide,
  tape: buildTape,
};

export const buildLook = (context: BaseAudioContext, look: SoundLook): LookNodes =>
  BUILDERS[look](context);
