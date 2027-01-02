import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** 只记录转盘会用到的那几样 */
class FakeDisc {
  currentTime = 0;
  playbackRate = 1;
  playState = "running";
  play() {
    this.playState = "running";
  }
  pause() {
    this.playState = "paused";
  }
  cancel() {
    this.currentTime = 0;
    this.playState = "idle";
  }
}

describe("turntable", () => {
  let made: FakeDisc[];
  let turntable: typeof import("./turntable");
  const canvas = () =>
    ({
      animate: () => {
        const disc = new FakeDisc();
        made.push(disc);
        return disc;
      },
    }) as unknown as HTMLElement;

  beforeEach(async () => {
    made = [];
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    vi.resetModules();
    turntable = await import("./turntable");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("用手按住就停，跟着手转，松开再慢慢转起来", () => {
    turntable.putOnTurntable(canvas(), "a");
    turntable.setTurning(true);
    vi.advanceTimersByTime(1500);
    made[0].currentTime = 1000;
    const hand = turntable.holdTurntable();
    expect(made[0].playState).toBe("paused");
    hand.turnBy(-3);
    expect(made[0].currentTime).toBe(24_000);
    // 按着的时候暂停再播放，也要等松手
    turntable.setTurning(false);
    turntable.setTurning(true);
    vi.advanceTimersByTime(500);
    expect(made[0].playState).toBe("paused");
    hand.release();
    vi.advanceTimersByTime(1500);
    expect(made[0].playbackRate).toBe(1);
  });

  it("起转逐渐加速到匀速，暂停慢慢停下", () => {
    turntable.putOnTurntable(canvas(), "a");
    expect(made[0].playState).toBe("paused");
    turntable.setTurning(true);
    vi.advanceTimersByTime(600);
    expect(made[0].playState).toBe("running");
    expect(made[0].playbackRate).toBeGreaterThan(0.3);
    expect(made[0].playbackRate).toBeLessThan(0.7);
    vi.advanceTimersByTime(900);
    expect(made[0].playbackRate).toBe(1);
    turntable.setTurning(false);
    vi.advanceTimersByTime(900);
    expect(made[0].playState).toBe("running");
    vi.advanceTimersByTime(1200);
    expect(made[0].playState).toBe("paused");
  });

  it("换页接着原来的角度，换歌从头开始", () => {
    const lift = turntable.putOnTurntable(canvas(), "a");
    made[0].currentTime = 5000;
    lift();
    turntable.putOnTurntable(canvas(), "a");
    expect(made[1].currentTime).toBe(5000);
    made[1].currentTime = 7000;
    // 全屏歌词盖在播放页上：两张同时在转，角度一致
    turntable.putOnTurntable(canvas(), "a");
    expect(made[2].currentTime).toBe(7000);
    turntable.putOnTurntable(canvas(), "b");
    expect(made[3].currentTime).toBe(0);
  });

  it("系统要求减少动态效果时不转", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    turntable.putOnTurntable(canvas(), "a");
    expect(made).toHaveLength(0);
  });

  it("单独一张也慢慢转起来、慢慢停住，不带动全站的转盘", () => {
    turntable.putOnTurntable(canvas(), "a");
    const alone = turntable.spinAlone(canvas())!;
    expect(made[1].playState).toBe("paused");
    alone.turn(true);
    vi.advanceTimersByTime(600);
    expect(made[1].playbackRate).toBeGreaterThan(0.2);
    expect(made[1].playbackRate).toBeLessThan(0.8);
    vi.advanceTimersByTime(900);
    expect(made[1].playbackRate).toBe(1);
    expect(made[0].playState).not.toBe("running");
    alone.turn(false);
    vi.advanceTimersByTime(900);
    expect(made[1].playState).toBe("running");
    vi.advanceTimersByTime(1200);
    expect(made[1].playState).toBe("paused");
  });
});
