/**
 * AudioEngine Singleton
 * Centrally manages the global AudioContext and the main audio graph.
 * This class exists outside the React lifecycle to prevent audio glitches during re-renders.
 */
import { FFT_SIZE, analyserHub } from "./AnalyserHub";
import { EQ_FREQUENCIES, EQ_Q, fromStoredBands, peakBoostDb, solveFilterGains } from "./eqResponse";
import { recordNodesCreated, recordNodesReleased } from "./audioGraphStats";

type AudioContextConstructor = new () => AudioContext;
type AudioEngineWindow = Window & {
  webkitAudioContext?: AudioContextConstructor;
};

export type ContextCreatedListener = (context: AudioContext) => void;

export class AudioEngine {
  private static instance: AudioEngine;
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private sourceNodes: Map<HTMLAudioElement, MediaElementAudioSourceNode> = new Map();
  /** 每个播放器的声音接到了哪里 */
  private targets = new Map<HTMLAudioElement, AudioNode>();
  /** 「每首歌差不多响」：要乘多少，和管这件事的节点。没用过就没有节点，线路和原来一样 */
  private levels = new WeakMap<HTMLAudioElement, number>();
  private levelNodes = new Map<HTMLAudioElement, GainNode>();
  /** 管淡入淡出的节点，排在最后、均衡器前面。没淡过就没有 */
  private faders = new Map<HTMLAudioElement, GainNode>();
  private eqNodes: BiquadFilterNode[] = [];
  private isInitialized = false;
  private isEQEnabled = false;
  private contextCreatedListeners = new Set<ContextCreatedListener>();
  // S2-1: destination 只允许一条入边。效果链接管输出后，引擎不再常连 destination。
  private outputOwnedByEffects = false;
  private fallbackConnected = false;
  // setVolume 可能先于 AudioContext 创建（hook 挂载时），先记住，建图时落到 masterGain。
  private userVolume = 1;

  // 调过的音色。可能先于 AudioContext 到来，先记住，建图时落到滤波器。
  private eqGains: number[] = EQ_FREQUENCIES.map(() => 0);
  /** 滤波器后面先降一点，提得多也不会超出满格 */
  private eqHeadroom: GainNode | null = null;
  private isComparing = false;

  private constructor() {
    // Private constructor for singleton. AudioContext is created lazily after a playback path asks for it.
  }

  public static getInstance(): AudioEngine {
    if (!AudioEngine.instance) {
      AudioEngine.instance = new AudioEngine();
    }
    return AudioEngine.instance;
  }

  private getAudioContextConstructor(): AudioContextConstructor | null {
    if (typeof window === "undefined") return null;
    return window.AudioContext || (window as AudioEngineWindow).webkitAudioContext || null;
  }

  private initContext(): AudioContext | null {
    if (this.context) return this.context;

    const ContextConstructor = this.getAudioContextConstructor();
    if (!ContextConstructor) return null;

    this.context = new ContextConstructor();

    // Create master nodes
    this.masterGain = this.context.createGain();
    this.masterGain.gain.value = this.userVolume;
    this.analyser = this.context.createAnalyser();
    this.analyser.fftSize = FFT_SIZE;
    this.analyser.smoothingTimeConstant = 0.8;
    analyserHub.attach(this.analyser);

    // Build default graph (EQ -> Gain -> Analyser -> Destination)
    this.initEQNodes();

    // Connect EQ chain
    if (this.eqNodes.length > 0 && this.masterGain) {
      for (let i = 0; i < this.eqNodes.length - 1; i++) {
        this.eqNodes[i].connect(this.eqNodes[i + 1]);
      }
      if (this.eqHeadroom) {
        this.eqNodes[this.eqNodes.length - 1].connect(this.eqHeadroom);
        this.eqHeadroom.connect(this.masterGain);
      }
    }

    this.masterGain.connect(this.analyser);
    this.connectFallbackOutput();

    // S2-3: 固定图节点只创建一次（masterGain + analyser + 10 段 EQ + 防爆音）。
    recordNodesCreated("graph", this.eqNodes.length + 3);

    // Notify lazy-attach subscribers exactly once per context creation. Listener
    // failures must not break audio initialization.
    const createdContext = this.context;
    for (const listener of this.contextCreatedListeners) {
      try {
        listener(createdContext);
      } catch {
        // ignore subscriber errors
      }
    }
    this.contextCreatedListeners.clear();

    return createdContext;
  }

  public ensureContext(): AudioContext | null {
    return this.initContext();
  }

  /**
   * Subscribe to lazy AudioContext creation. When the context already exists the
   * listener runs synchronously; otherwise it runs once on creation. Returns an
   * unsubscribe function.
   */
  public onContextCreated(listener: ContextCreatedListener): () => void {
    if (this.context) {
      listener(this.context);
      return () => {};
    }

    this.contextCreatedListeners.add(listener);
    return () => {
      this.contextCreatedListeners.delete(listener);
    };
  }

  private initEQNodes(): void {
    if (!this.context) return;

    const context = this.context;
    this.eqNodes = EQ_FREQUENCIES.map((frequency) => {
      const filter = context.createBiquadFilter();
      filter.type = "peaking";
      filter.frequency.value = Math.min(frequency, context.sampleRate / 2);
      filter.Q.value = EQ_Q;
      filter.gain.value = 0;
      return filter;
    });
    this.eqHeadroom = context.createGain();
    this.applyEQ();
  }

  /**
   * Returns the first node in the EQ chain, or masterGain if EQ is disabled.
   */
  public getEQChainEntry(): AudioNode | null {
    if (this.isEQEnabled && this.eqNodes.length > 0) {
      return this.eqNodes[0];
    }
    return this.masterGain;
  }

  public setEQEnabled(enabled: boolean): void {
    if (this.isEQEnabled === enabled) {
      return;
    }
    this.isEQEnabled = enabled;
    const entry = this.getEQChainEntry();
    if (!entry) return;
    for (const audioElement of this.sourceNodes.keys()) {
      const fader = this.faders.get(audioElement);
      if (fader) {
        // 只换它后面的线：绕过它，两首歌衔接时就都是满音量
        fader.disconnect();
        fader.connect(entry);
      } else {
        this.connectDeck(audioElement, entry);
      }
    }
  }

  /** 给一个播放器接上管淡入淡出的节点；之后开关均衡器，它也一直在线路里 */
  public insertFader(audioElement: HTMLAudioElement, fader: GainNode): void {
    const entry = this.getEQChainEntry();
    if (!entry || !this.createMediaSource(audioElement)) return;
    this.faders.set(audioElement, fader);
    fader.connect(entry);
    this.connectDeck(audioElement, fader);
  }

  /** 拆掉淡入淡出的节点，声音直接接回均衡器 */
  public removeFader(audioElement: HTMLAudioElement): void {
    const fader = this.faders.get(audioElement);
    if (!fader) return;
    fader.disconnect();
    this.faders.delete(audioElement);
    const entry = this.getEQChainEntry();
    if (entry) this.connectDeck(audioElement, entry);
  }

  /** 把一个播放器的声音改接到别处；调过音量的，从管音量的那个节点接出去 */
  private connectDeck(audioElement: HTMLAudioElement, target: AudioNode): void {
    const source = this.createMediaSource(audioElement);
    if (!source) return;
    const output = this.levelNodes.get(audioElement) ?? source;
    if (this.targets.has(audioElement)) output.disconnect();
    output.connect(target);
    this.targets.set(audioElement, target);
    this.setLevel(audioElement, this.levels.get(audioElement) ?? 1);
  }

  /**
   * 单独给一个播放器调音量（0–1），和用户的音量互不影响。
   * seconds 为 0 是换歌时直接摆好；正放着的时候给几秒，慢慢挪过去。
   */
  public setLevel(audioElement: HTMLAudioElement, level: number, seconds = 0): void {
    this.levels.set(audioElement, level);
    let node = this.levelNodes.get(audioElement);
    const source = this.sourceNodes.get(audioElement);
    const target = this.targets.get(audioElement);
    if (!this.context || !source || !target) return;
    if (!node) {
      if (level === 1) return;
      node = this.context.createGain();
      this.levelNodes.set(audioElement, node);
      recordNodesCreated("graph");
      node.connect(target);
      source.disconnect();
      source.connect(node);
    }
    const now = this.context.currentTime;
    const from = node.gain.value;
    node.gain.cancelScheduledValues(now);
    node.gain.setValueAtTime(seconds > 0 ? from : level, now);
    if (seconds > 0) node.gain.linearRampToValueAtTime(level, now + seconds);
  }

  /**
   * Initializes the engine with a MediaElement (HTMLAudioElement).
   * Ensures that createMediaElementSource is only called once per element.
   */
  public init(audioElement: HTMLAudioElement): void {
    const context = this.initContext();
    if (!context || !audioElement) return;

    if (!this.sourceNodes.has(audioElement)) {
      try {
        const sourceNode = context.createMediaElementSource(audioElement);
        this.sourceNodes.set(audioElement, sourceNode);
        recordNodesCreated("media-source");
        const entry = this.getEQChainEntry();
        if (entry) this.connectDeck(audioElement, entry);
      } catch (e) {
        console.warn("AudioEngine: Source node creation failed", e);
      }
    }

    this.isInitialized = true;
  }

  /**
   * Returns an existing MediaElementSourceNode or creates a new one safely.
   */
  public createMediaSource(audioElement: HTMLAudioElement): MediaElementAudioSourceNode | null {
    const context = this.initContext();
    if (!context || !audioElement) return null;

    let sourceNode = this.sourceNodes.get(audioElement);
    if (!sourceNode) {
      try {
        sourceNode = context.createMediaElementSource(audioElement);
        this.sourceNodes.set(audioElement, sourceNode);
        recordNodesCreated("media-source");
      } catch (e) {
        console.warn("AudioEngine: Could not create media source", e);
        return null;
      }
    }
    return sourceNode;
  }

  /**
   * S2-3: 释放某个媒体元素拥有的 MediaElementSource。
   * 只应在音频元素被永久丢弃时调用（同一元素无法二次 createMediaElementSource，
   * 切歌只换 src，不换元素，因此播放路径不应调用这里）。
   */
  public releaseElement(audioElement: HTMLAudioElement): boolean {
    const sourceNode = this.sourceNodes.get(audioElement);
    if (!sourceNode) return false;

    try {
      sourceNode.disconnect();
    } catch {
      // 已断开时忽略。
    }
    this.sourceNodes.delete(audioElement);
    this.targets.delete(audioElement);
    this.faders.get(audioElement)?.disconnect();
    this.faders.delete(audioElement);
    if (this.levelNodes.get(audioElement)) {
      this.levelNodes.get(audioElement)!.disconnect();
      this.levelNodes.delete(audioElement);
      recordNodesReleased("graph");
    }
    recordNodesReleased("media-source");
    return true;
  }

  /** S2-3: 生命周期探针——当前持有的图节点总数（创建后应恒定）。 */
  public getNodeCount(): number {
    return (
      (this.masterGain ? 1 : 0) +
      (this.analyser ? 1 : 0) +
      (this.eqHeadroom ? 1 : 0) +
      this.eqNodes.length +
      this.levelNodes.size +
      this.sourceNodes.size
    );
  }

  /** S2-3: 当前仍持有 MediaElementSource 的元素数量。 */
  public get sourceElementCount(): number {
    return this.sourceNodes.size;
  }

  public getContext(): AudioContext | null {
    return this.context;
  }

  public getAudioContext(): AudioContext | null {
    return this.context;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public getMasterGain(): GainNode | null {
    return this.masterGain;
  }

  public getDestination(): AudioNode | null {
    return this.context?.destination ?? null;
  }

  /**
   * S2-1: 效果链未接管输出时的唯一兜底入口（analyser -> destination）。
   * 幂等：重复调用不会产生重复边。
   */
  public connectFallbackOutput(): void {
    if (this.outputOwnedByEffects) return;
    if (this.fallbackConnected) return;
    if (!this.analyser || !this.context) return;

    this.analyser.connect(this.context.destination);
    this.fallbackConnected = true;
  }

  /**
   * S2-1: 效果链接管 destination 前先摘掉兜底直连，保证 destination 始终只有一条入边。
   */
  public setOutputOwnedByEffects(owned: boolean): void {
    if (owned && this.fallbackConnected && this.analyser && this.context) {
      try {
        this.analyser.disconnect(this.context.destination);
      } catch {
        // 已断开或上下文已关闭时忽略。
      }
      this.fallbackConnected = false;
    }
    this.outputOwnedByEffects = owned;
  }

  /** 收下 30 格的存档；每个滑杆只管它标的那个频率 */
  public updateEQ(bands: number[]): void {
    this.eqGains = fromStoredBands(bands);
    this.applyEQ();
  }

  /** 听原声：滤波器先归零，整体响度不变，比的只是音色 */
  public setEQComparing(isComparing: boolean): void {
    if (this.isComparing === isComparing) return;
    this.isComparing = isComparing;
    this.applyEQ();
  }

  private applyEQ(): void {
    if (!this.context || !this.eqHeadroom) return;
    const { currentTime, sampleRate } = this.context;
    const gains = solveFilterGains(this.eqGains, sampleRate);
    this.eqNodes.forEach((filter, i) => {
      filter.gain.setTargetAtTime(this.isComparing ? 0 : gains[i], currentTime, 0.02);
    });
    const headroom = 10 ** (-peakBoostDb(gains, sampleRate) / 20);
    this.eqHeadroom.gain.setTargetAtTime(headroom, currentTime, 0.02);
  }

  public setVolume(volume: number): void {
    this.userVolume = volume;
    if (this.masterGain && this.context) {
      this.masterGain.gain.setTargetAtTime(volume, this.context.currentTime, 0.01);
    }
  }

  public async resume(): Promise<void> {
    const context = this.initContext();
    if (context && context.state === "suspended") {
      await context.resume();
    }
  }

  public async suspend(): Promise<void> {
    if (this.context && this.context.state === "running") {
      await this.context.suspend();
    }
  }

  public getByteFrequencyData(array: Uint8Array): void {
    if (!this.analyser) return;

    // 兼容旧调用：长度匹配时复用 AnalyserHub 的帧缓冲，避免出现第二份 FFT 读取。
    if (
      analyserHub.getAnalyser() === this.analyser &&
      array.length === analyserHub.frequencyBinCount
    ) {
      array.set(analyserHub.getFrequencyData());
      return;
    }

    this.analyser.getByteFrequencyData(array as Uint8Array<ArrayBuffer>);
  }

  public get fftSize(): number {
    return analyserHub.fftSize;
  }

  public get frequencyBinCount(): number {
    return analyserHub.frequencyBinCount;
  }
}
