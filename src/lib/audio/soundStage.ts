import { buildGuard, buildLook, type LookNodes, type SoundLook } from "./soundLooks";

/** 开、关、换都用这么久淡过去 */
const FADE_SECONDS = 0.02;
const SETTLED_SECONDS = 0.3;
/** 新接的线路先空跑一会儿再淡入：磁带里有延时，一接上就出声会「嗒」一下 */
const WARM_SECONDS = 0.04;
/** 淡完再拆，留足余量 */
const TIDY_MS = (WARM_SECONDS + SETTLED_SECONDS) * 1000 + 60;

interface Running {
  look: SoundLook;
  nodes: LookNodes;
  fader: GainNode;
  /** 什么时候开始淡出的，没在淡出是 null */
  leftAt: number | null;
}

/**
 * 接在播放线路最后面的一段。没开音效时只多过一个 1 倍的音量，声音一点不变；
 * 开的时候另接一路，两路淡入淡出，不拆正在出声的线。
 */
class SoundStage {
  private context: BaseAudioContext | null = null;
  private input: GainNode | null = null;
  private dry: GainNode | null = null;
  private output: GainNode | null = null;
  private guard: AudioNode | null = null;
  private running: Running[] = [];
  private look: SoundLook | null = null;
  private depth = 0.5;

  /** 接到 source 后面，返回该往外接的那一头。同一个声音引擎里重复调用不会多接 */
  attach(context: BaseAudioContext, source: AudioNode): AudioNode {
    if (this.context !== context || !this.input || !this.output) {
      this.context = context;
      this.running = [];
      this.input = context.createGain();
      // 单声道的歌先变成左右两路一样的，后面的处理才不会丢掉一边
      this.input.channelCount = 2;
      this.input.channelCountMode = "explicit";
      this.dry = context.createGain();
      this.output = context.createGain();
      const guard = buildGuard(context);
      this.guard = guard.input;
      this.input.connect(this.dry);
      this.dry.connect(this.output);
      guard.output.connect(this.output);
      if (this.look) this.start(this.look);
    }
    source.connect(this.input);
    return this.output;
  }

  /** 换成哪一种、多深；null 是原声。还没开始放歌时先记着，接上就生效 */
  set(look: SoundLook | null, depth: number): void {
    this.depth = depth;
    if (look === this.look) {
      this.running.find((item) => item.look === look)?.nodes.setDepth(depth);
      return;
    }
    this.look = look;
    if (!this.context) return;
    const wait = look && !this.running.some((item) => item.look === look) ? WARM_SECONDS : 0;
    for (const item of this.running) {
      if (item.leftAt !== null) continue;
      item.leftAt = performance.now();
      this.fade(item.fader.gain, 0, wait);
    }
    if (look) this.start(look, wait);
    else if (this.dry) this.fade(this.dry.gain, 1);
    setTimeout(() => this.tidy(), TIDY_MS + 40);
  }

  /** 现在接着几段音效，淡完后最多一段 */
  getRunningCount(): number {
    return this.running.length;
  }

  private start(look: SoundLook, wait = 0): void {
    const { context, input, guard, dry } = this;
    if (!context || !input || !guard || !dry) return;
    let item = this.running.find((old) => old.look === look);
    if (!item) {
      const nodes = buildLook(context, look);
      const fader = context.createGain();
      fader.gain.value = 0;
      nodes.output.connect(fader);
      fader.connect(guard);
      input.connect(nodes.input);
      item = { look, nodes, fader, leftAt: null };
      this.running.push(item);
    }
    item.leftAt = null;
    item.nodes.setDepth(this.depth);
    this.fade(item.fader.gain, 1, wait);
    this.fade(dry.gain, 0, wait);
  }

  private fade(param: AudioParam, to: number, wait = 0): void {
    const now = this.context?.currentTime ?? 0;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(to, now + wait, FADE_SECONDS);
    // 慢慢靠近到不了头，最后要正好是这个数，原声才一点不差
    param.setValueAtTime(to, now + wait + SETTLED_SECONDS);
  }

  private tidy(): void {
    this.running = this.running.filter((item) => {
      // 来回切得快时，刚开始淡出的先留着，等它自己那次再拆
      if (item.leftAt === null || performance.now() - item.leftAt < TIDY_MS) return true;
      this.input?.disconnect(item.nodes.input);
      item.nodes.output.disconnect();
      item.fader.disconnect();
      item.nodes.stop();
      return false;
    });
  }
}

export const soundStage = new SoundStage();
export { SoundStage };
