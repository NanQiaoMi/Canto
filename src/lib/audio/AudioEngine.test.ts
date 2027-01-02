import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioEngine } from "./AudioEngine";
import { getAudioGraphStats, resetAudioGraphStats } from "./audioGraphStats";

type ConnectableNode = {
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
};

function connectable(): ConnectableNode {
  return {
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
}

class FakeAudioContext {
  static created = 0;

  currentTime = 0;
  destination = connectable();
  sampleRate = 44100;
  state: AudioContextState = "suspended";

  constructor() {
    FakeAudioContext.created += 1;
  }

  createAnalyser() {
    return {
      ...connectable(),
      fftSize: 0,
      frequencyBinCount: 1024,
      getByteFrequencyData: vi.fn(),
      smoothingTimeConstant: 0,
    };
  }

  createBiquadFilter() {
    return {
      ...connectable(),
      Q: { value: 0 },
      frequency: { value: 0 },
      gain: { value: 0, setTargetAtTime: vi.fn() },
      type: "peaking" as BiquadFilterType,
    };
  }

  gains: ReturnType<FakeAudioContext["makeGain"]>[] = [];

  makeGain() {
    const gain = {
      value: 1,
      setTargetAtTime: vi.fn(),
      cancelScheduledValues: vi.fn(),
      setValueAtTime: vi.fn((value: number) => {
        gain.value = value;
      }),
      linearRampToValueAtTime: vi.fn((value: number) => {
        gain.value = value;
      }),
    };
    return { ...connectable(), gain };
  }

  createGain() {
    const node = this.makeGain();
    this.gains.push(node);
    return node;
  }

  createMediaElementSource() {
    return connectable();
  }

  async resume() {
    this.state = "running";
  }

  async suspend() {
    this.state = "suspended";
  }
}

function resetAudioEngine() {
  Reflect.set(AudioEngine, "instance", undefined);
  FakeAudioContext.created = 0;
}

function destinationEdges(engine: AudioEngine): number {
  const analyser = engine.getAnalyser() as unknown as {
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  };
  const destination = engine.getContext()!.destination;
  const connects = analyser.connect.mock.calls.filter(([to]) => to === destination).length;
  const disconnects = analyser.disconnect.mock.calls.filter(([to]) => to === destination).length;
  return connects - disconnects;
}

describe("AudioEngine", () => {
  beforeEach(() => {
    resetAudioEngine();
    resetAudioGraphStats();
    vi.stubGlobal("AudioContext", FakeAudioContext);
    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      value: FakeAudioContext,
    });
  });

  afterEach(() => {
    resetAudioEngine();
    vi.unstubAllGlobals();
  });

  it("does not create AudioContext when the singleton is only inspected", () => {
    const engine = AudioEngine.getInstance();

    expect(FakeAudioContext.created).toBe(0);
    expect(engine.getContext()).toBeNull();
    expect(engine.getAnalyser()).toBeNull();

    engine.setVolume(0.5);
    engine.updateEQ([1, 2, 3]);

    expect(FakeAudioContext.created).toBe(0);
  });

  it("creates the AudioContext when an audio element is initialized", () => {
    const engine = AudioEngine.getInstance();

    engine.init(document.createElement("audio"));

    expect(FakeAudioContext.created).toBe(1);
    expect(engine.getContext()).not.toBeNull();
    expect(engine.getAnalyser()).not.toBeNull();
  });

  it("can lazily create and resume the AudioContext for playback", async () => {
    const engine = AudioEngine.getInstance();

    await engine.resume();

    expect(FakeAudioContext.created).toBe(1);
    expect(engine.getContext()?.state).toBe("running");
  });

  it("returns masterGain by default when EQ is disabled and eqNodes[0] when EQ is enabled", () => {
    const engine = AudioEngine.getInstance();
    const audio = document.createElement("audio");
    engine.init(audio);

    const masterGain = engine.getMasterGain();
    expect(masterGain).not.toBeNull();
    expect(engine.getEQChainEntry()).toBe(masterGain);

    const firstEqNode = (engine as unknown as { eqNodes: AudioNode[] }).eqNodes[0];
    expect(firstEqNode).toBeDefined();

    engine.setEQEnabled(true);
    expect(engine.getEQChainEntry()).toBe(firstEqNode);
  });

  it("toggling setEQEnabled(false) disconnects and reconnects sources to masterGain", () => {
    const engine = AudioEngine.getInstance();
    const audio = document.createElement("audio");
    engine.init(audio);

    const sourceNode = engine.createMediaSource(audio)!;
    const masterGain = engine.getMasterGain()!;
    const firstEqNode = (engine as unknown as { eqNodes: AudioNode[] }).eqNodes[0];

    // Initially connected to masterGain because EQ is disabled by default
    expect(sourceNode.connect).toHaveBeenCalledWith(masterGain);

    // Enable EQ -> disconnects and reconnects to first EQ node
    engine.setEQEnabled(true);
    expect(sourceNode.disconnect).toHaveBeenCalledTimes(1);
    expect(sourceNode.connect).toHaveBeenLastCalledWith(firstEqNode);

    // Toggle EQ back to false -> disconnects and reconnects to masterGain
    engine.setEQEnabled(false);
    expect(sourceNode.disconnect).toHaveBeenCalledTimes(2);
    expect(sourceNode.connect).toHaveBeenLastCalledWith(masterGain);
  });

  it("keeps the last EQ until the context exists, and only zeroes the filters while comparing", () => {
    const engine = AudioEngine.getInstance();
    const bands = new Array(30).fill(0);
    bands[17] = 6; // 1 kHz 滑杆
    engine.updateEQ(bands);
    engine.init(document.createElement("audio"));

    const { eqNodes, eqHeadroom } = engine as unknown as {
      eqNodes: {
        frequency: { value: number };
        gain: { setTargetAtTime: ReturnType<typeof vi.fn> };
      }[];
      eqHeadroom: { gain: { setTargetAtTime: ReturnType<typeof vi.fn> } };
    };
    const last = (node: { gain: { setTargetAtTime: ReturnType<typeof vi.fn> } }) =>
      node.gain.setTargetAtTime.mock.lastCall?.[0] as number;

    expect(eqNodes[5].frequency.value).toBe(1000);
    expect(last(eqNodes[5])).toBeGreaterThan(5);
    const headroom = last(eqHeadroom);
    expect(headroom).toBeLessThan(0.52);

    engine.setEQComparing(true);
    expect(eqNodes.map(last)).toEqual(new Array(10).fill(0));
    expect(last(eqHeadroom)).toBe(headroom);

    engine.setEQComparing(false);
    expect(last(eqNodes[5])).toBeGreaterThan(5);
  });

  it("writes user volume only to masterGain and keeps the media element at full scale", () => {
    const engine = AudioEngine.getInstance();
    const audio = document.createElement("audio");
    audio.volume = 1;
    engine.init(audio);

    const masterGain = engine.getMasterGain()!;
    engine.setVolume(0.5);

    expect(masterGain.gain.setTargetAtTime).toHaveBeenCalledTimes(1);
    expect(masterGain.gain.setTargetAtTime).toHaveBeenCalledWith(0.5, 0, 0.01);
    expect(audio.volume).toBe(1);
    expect(20 * Math.log10(0.5)).toBeCloseTo(-6.02, 1);
  });

  it("applies the last requested volume when the context is created later", () => {
    const engine = AudioEngine.getInstance();
    engine.setVolume(0.5);
    engine.init(document.createElement("audio"));

    const masterGain = engine.getMasterGain()!;
    expect(masterGain.gain.value).toBe(0.5);
    expect(masterGain.gain.setTargetAtTime).not.toHaveBeenCalled();
  });

  it("mutes through the same masterGain point without touching element volume", () => {
    const engine = AudioEngine.getInstance();
    const audio = document.createElement("audio");
    audio.volume = 1;
    engine.init(audio);

    const masterGain = engine.getMasterGain()!;
    engine.setVolume(0);

    expect(masterGain.gain.setTargetAtTime).toHaveBeenCalledTimes(1);
    expect(masterGain.gain.setTargetAtTime).toHaveBeenCalledWith(0, 0, 0.01);
    expect(audio.volume).toBe(1);
  });

  it("keeps one fallback destination edge and hands it to the effects owner idempotently", () => {
    const engine = AudioEngine.getInstance();
    const audio = document.createElement("audio");
    engine.init(audio);

    expect(destinationEdges(engine)).toBe(1);
    engine.connectFallbackOutput();
    expect(destinationEdges(engine)).toBe(1);

    engine.setOutputOwnedByEffects(true);
    expect(destinationEdges(engine)).toBe(0);
    engine.connectFallbackOutput();
    expect(destinationEdges(engine)).toBe(0);

    engine.setOutputOwnedByEffects(false);
    engine.connectFallbackOutput();
    expect(destinationEdges(engine)).toBe(1);
  });

  it("releases a media source when its element is discarded, and not before", () => {
    const engine = AudioEngine.getInstance();
    const audio = document.createElement("audio");
    engine.init(audio);
    const sourceNode = engine.createMediaSource(audio)!;
    const nodesBefore = engine.getNodeCount();

    expect(engine.sourceElementCount).toBe(1);
    expect(engine.releaseElement(audio)).toBe(true);

    expect(sourceNode.disconnect).toHaveBeenCalled();
    expect(engine.sourceElementCount).toBe(0);
    expect(engine.getNodeCount()).toBe(nodesBefore - 1);
    expect(getAudioGraphStats().mediaSourceNodes).toBe(0);

    // 幂等：重复释放不再计入，避免计数器变负。
    expect(engine.releaseElement(audio)).toBe(false);
    expect(getAudioGraphStats().releasedNodes).toBe(1);
  });

  it("does not disconnect or reconnect if setEQEnabled is called with the same value", () => {
    const engine = AudioEngine.getInstance();
    const audio = document.createElement("audio");
    engine.init(audio);

    const sourceNode = engine.createMediaSource(audio)!;
    expect(sourceNode.disconnect).toHaveBeenCalledTimes(0);

    // Calling setEQEnabled(false) when already false returns early
    engine.setEQEnabled(false);
    expect(sourceNode.disconnect).toHaveBeenCalledTimes(0);

    // Enable EQ
    engine.setEQEnabled(true);
    expect(sourceNode.disconnect).toHaveBeenCalledTimes(1);

    // Calling setEQEnabled(true) when already true returns early
    engine.setEQEnabled(true);
    expect(sourceNode.disconnect).toHaveBeenCalledTimes(1);
  });

  it("notifies onContextCreated immediately when the context already exists", () => {
    const engine = AudioEngine.getInstance();
    engine.init(document.createElement("audio"));

    const listener = vi.fn();
    const unsubscribe = engine.onContextCreated(listener);

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(engine.getAudioContext());
    unsubscribe();
  });

  it("defers onContextCreated until lazy creation and notifies subscribers once", () => {
    const engine = AudioEngine.getInstance();
    const listener = vi.fn();
    engine.onContextCreated(listener);

    expect(listener).not.toHaveBeenCalled();

    engine.ensureContext();
    expect(listener).toHaveBeenCalledTimes(1);

    const lateListener = vi.fn();
    engine.onContextCreated(lateListener);
    expect(lateListener).toHaveBeenCalledTimes(1);
  });

  it("does not notify a deferred listener after it unsubscribes", () => {
    const engine = AudioEngine.getInstance();
    const listener = vi.fn();

    const unsubscribe = engine.onContextCreated(listener);
    unsubscribe();

    engine.ensureContext();
    expect(listener).not.toHaveBeenCalled();
  });

  it("没打开「每首歌差不多响」时不加节点；打开后夹在中间，改接均衡器也还在", () => {
    const engine = AudioEngine.getInstance();
    const audio = {} as HTMLAudioElement;
    engine.init(audio);
    const context = engine.getContext() as unknown as FakeAudioContext;
    const source = engine.createMediaSource(audio) as unknown as ConnectableNode;
    const before = context.gains.length;
    engine.setLevel(audio, 1);
    expect(context.gains).toHaveLength(before);
    expect(source.disconnect).not.toHaveBeenCalled();

    engine.setLevel(audio, 0.5);
    const level = context.gains.at(-1)!;
    expect(context.gains).toHaveLength(before + 1);
    expect(level.gain.value).toBe(0.5);
    expect(source.connect).toHaveBeenLastCalledWith(level);
    expect(level.connect).toHaveBeenLastCalledWith(engine.getMasterGain());

    engine.setEQEnabled(true);
    expect(level.connect).toHaveBeenLastCalledWith(engine.getEQChainEntry());
    expect(source.connect).toHaveBeenLastCalledWith(level);

    engine.setLevel(audio, 1, 2);
    expect(level.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(1, 2);
    expect(context.gains).toHaveLength(before + 1);
    expect(engine.releaseElement(audio)).toBe(true);
    expect(level.disconnect).toHaveBeenCalled();
  });

  it("声音线路还没建好就定了音量，建好时照着来", () => {
    const engine = AudioEngine.getInstance();
    const audio = {} as HTMLAudioElement;
    engine.setLevel(audio, 0.3);
    expect(FakeAudioContext.created).toBe(0);
    engine.init(audio);
    const context = engine.getContext() as unknown as FakeAudioContext;
    expect(context.gains.at(-1)!.gain.value).toBe(0.3);
  });
});
