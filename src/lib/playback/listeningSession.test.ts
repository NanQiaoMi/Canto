import { describe, expect, it, vi } from "vitest";
import { createListeningSession } from "./listeningSession";

function setup() {
  const onPlay = vi.fn();
  const onListen = vi.fn();
  const session = createListeningSession<string>({
    minSeconds: 5,
    flushSeconds: 15,
    onPlay: (play, seconds) => onPlay(play.song, seconds),
    onListen: (play, seconds) => onListen(play.song, seconds),
  });
  let now = 1_000_000;
  let position = 0;
  return {
    session,
    onPlay,
    total: () =>
      [...onPlay.mock.calls, ...onListen.mock.calls].reduce((sum, [, s]) => sum + s, 0) as number,
    seek: (to: number) => (position = to),
    wait: (seconds: number) => (now += seconds * 1000),
    run: (seconds: number, { rate = 1, duration = 200, id = "a" } = {}) => {
      for (let i = 0; i < seconds * 4; i += 1) {
        now += 250;
        position += 0.25 * rate;
        if (position >= duration) position -= duration;
        session.tick({ songId: id, song: id, position, duration, playbackRate: rate, now });
      }
    },
  };
}

describe("createListeningSession", () => {
  it("快进、倒退不虚增时长", () => {
    const t = setup();
    t.run(10);
    t.seek(150);
    t.run(5);
    t.seek(20);
    t.run(5);
    t.session.finish();
    expect(t.onPlay).toHaveBeenCalledTimes(1);
    expect(t.total()).toBeGreaterThanOrEqual(18);
    expect(t.total()).toBeLessThanOrEqual(20);
  });

  it("暂停时拖进度、再等很久才继续，不计入", () => {
    const t = setup();
    t.run(10);
    t.session.suspend();
    t.wait(600);
    t.seek(120);
    t.run(10);
    t.session.finish();
    expect(t.total()).toBeLessThanOrEqual(20);
    expect(t.onPlay).toHaveBeenCalledTimes(1);
  });

  it("倍速按真实时间算", () => {
    const t = setup();
    t.run(20, { rate: 2 });
    t.session.finish();
    expect(t.total()).toBeGreaterThanOrEqual(19);
    expect(t.total()).toBeLessThanOrEqual(20);
  });

  it("反复快进、每段不满 5 秒也按累计算；没听满就切歌不算", () => {
    const t = setup();
    t.run(3, { id: "a" });
    t.seek(0);
    t.run(3, { id: "b" });
    expect(t.onPlay).not.toHaveBeenCalled();
    t.seek(100);
    t.run(3, { id: "b" });
    expect(t.onPlay.mock.calls.map(([song]) => song)).toEqual(["b"]);
  });

  it("原生循环每一遍算一次", () => {
    const t = setup();
    t.run(33, { duration: 10 });
    expect(t.onPlay).toHaveBeenCalledTimes(3);
  });
});
