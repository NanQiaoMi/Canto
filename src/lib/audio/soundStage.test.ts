import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SOUND_LOOKS, guardShape } from "./soundLooks";
import { SoundStage } from "./soundStage";

class Param {
  value = 0;
  cancelScheduledValues = vi.fn();
  setTargetAtTime = vi.fn((value: number) => void (this.value = value));
  setValueAtTime = vi.fn((value: number) => void (this.value = value));
}
class Node {
  outs = new Set<Node>();
  gain = new Param();
  frequency = new Param();
  delayTime = new Param();
  Q = new Param();
  channelCount = 2;
  channelCountMode = "max";
  buffer: unknown = null;
  curve: unknown = null;
  type = "";
  start = vi.fn();
  stop = vi.fn();
  connect(to: Node) {
    if (to instanceof Node) this.outs.add(to);
    return to;
  }
  disconnect(to?: Node) {
    if (to) this.outs.delete(to);
    else this.outs.clear();
  }
}
const fakeContext = () => {
  const oscillators: Node[] = [];
  const make = () => new Node();
  return {
    oscillators,
    currentTime: 0,
    sampleRate: 1000,
    createGain: make,
    createBiquadFilter: make,
    createConvolver: make,
    createWaveShaper: make,
    createDelay: make,
    createChannelSplitter: make,
    createChannelMerger: make,
    createOscillator: () => {
      const node = new Node();
      oscillators.push(node);
      return node;
    },
    createBuffer: (_: number, length: number) => {
      const channels = [new Float32Array(length), new Float32Array(length)];
      return { getChannelData: (i: number) => channels[i] };
    },
  };
};

const setup = () => {
  const context = fakeContext();
  const source = new Node();
  const stage = new SoundStage();
  const attach = () =>
    stage.attach(context as unknown as AudioContext, source as unknown as AudioNode);
  const output = attach() as unknown as Node;
  const [input] = source.outs;
  const [dry] = input.outs;
  return { context, source, stage, attach, output, input, dry };
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("音效接在播放线路最后", () => {
  it("没开时只过一个 1 倍的音量；换播放器元件重接也不会多接", () => {
    const { source, attach, input, output, dry } = setup();
    dry.gain.value ||= 1;
    expect(input.outs.size).toBe(1);
    expect(dry.outs).toEqual(new Set([output]));
    expect(dry.gain.setTargetAtTime).not.toHaveBeenCalled();
    expect(attach()).toBe(output);
    expect(source.outs.size).toBe(1);
  });

  it("单声道的歌先变成左右两路", () => {
    expect(setup().input).toMatchObject({ channelCount: 2, channelCountMode: "explicit" });
  });

  it("开、换、关都不拆原来的线，淡完以后才拆掉用不着的", () => {
    const { stage, input, dry } = setup();
    stage.set("room", 0.5);
    expect(dry.gain.value).toBe(0);
    expect(input.outs.has(dry)).toBe(true);
    stage.set("tape", 0.5);
    expect(stage.getRunningCount()).toBe(2);
    vi.advanceTimersByTime(1000);
    expect(stage.getRunningCount()).toBe(1);
    stage.set(null, 0.5);
    expect(dry.gain.value).toBe(1);
    expect(input.outs.size).toBe(2);
    vi.advanceTimersByTime(1000);
    expect(input.outs).toEqual(new Set([dry]));
  });

  it("来回切得很快：刚淡出的不会被提前剪断，回来的那种不重复接", () => {
    const { stage } = setup();
    stage.set("room", 0.5);
    vi.advanceTimersByTime(1000);
    stage.set("radio", 0.5);
    vi.advanceTimersByTime(250);
    stage.set("room", 0.5);
    expect(stage.getRunningCount()).toBe(2);
    vi.advanceTimersByTime(200);
    expect(stage.getRunningCount()).toBe(2);
    vi.advanceTimersByTime(1000);
    expect(stage.getRunningCount()).toBe(1);
  });

  it("还没放歌就选好的，接上以后生效；磁带关掉后不再空转", () => {
    const context = fakeContext();
    const stage = new SoundStage();
    stage.set("tape", 1);
    expect(stage.getRunningCount()).toBe(0);
    stage.attach(context as unknown as AudioContext, new Node() as unknown as AudioNode);
    expect(stage.getRunningCount()).toBe(1);
    stage.set(null, 1);
    vi.advanceTimersByTime(1000);
    expect(context.oscillators).toHaveLength(2);
    for (const wave of context.oscillators) expect(wave.stop).toHaveBeenCalled();
  });

  it("六种都搭得起来，拖深浅不重接", () => {
    for (const look of SOUND_LOOKS) {
      const { stage, input } = setup();
      stage.set(look, 0);
      const before = [...input.outs];
      stage.set(look, 1);
      expect([...input.outs], look).toEqual(before);
    }
  });
});

it("防破音：平常的声音原样过，再大也到不了 1 以上", () => {
  for (const x of [-0.8, -0.3, 0, 0.5, 0.8]) expect(guardShape(x / 2)).toBeCloseTo(x, 10);
  let last = 0;
  for (let x = 0; x <= 2; x += 0.05) {
    const y = guardShape(x / 2);
    expect(y).toBeGreaterThanOrEqual(last);
    expect(y).toBeLessThanOrEqual(1);
    expect(guardShape(-x / 2)).toBeCloseTo(-y, 10);
    last = y;
  }
});
