/**
 * 集成测试：不打开任何面板，只挂播放器，播放记录也要写全。
 *
 * 用真实的 useAudioPlayer / mediaBridge / store，只替换音频图、网络解析和 audio 元素本身。
 * audio 元素由测试推动：play(秒) 每 250ms 走一步并派发 timeupdate，与浏览器节奏一致。
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";

vi.mock("@/lib/audio/AudioEngine", () => {
  const engine = {
    init: vi.fn(),
    getAnalyser: () => null,
    getContext: () => null,
    resume: vi.fn(async () => {}),
    setVolume: vi.fn(),
    setLevel: vi.fn(),
    setEQEnabled: vi.fn(),
    updateEQ: vi.fn(),
  };
  return { AudioEngine: { getInstance: () => engine } };
});
vi.mock("@/lib/audio/CrossfadeMixer", () => {
  const mixer = {
    prepareForDirectPlayback: vi.fn(),
    pauseAndReset: (audio: HTMLAudioElement) => audio.pause(),
  };
  return { CrossfadeMixer: { getInstance: () => mixer } };
});
vi.mock("@/services/MultiSourceResolver", () => ({
  multiSourceResolver: {
    invalidateSong: vi.fn(),
    resolvePlayableAudio: vi.fn(async () => null),
    fetchOnlineLyrics: vi.fn(async () => ({})),
    fetchOnlineCover: vi.fn(async () => null),
  },
}));
vi.mock("@/lib/audio/audioPrefetcher", () => ({
  audioPrefetcher: { prefetchSong: vi.fn(async () => {}) },
}));

const DURATION = 200;
let root: Root | null = null;

class FakeAudio extends EventTarget {
  static created: FakeAudio[] = [];
  src = "";
  currentTime = 0;
  duration = DURATION;
  playbackRate = 1;
  defaultPlaybackRate = 1;
  volume = 1;
  loop = false;
  paused = true;
  ended = false;
  readyState = 4;
  error = null;
  crossOrigin = "";
  buffered = { length: 0, end: () => 0 };
  constructor() {
    super();
    FakeAudio.created.push(this);
  }
  get currentSrc() {
    return this.src;
  }
  load() {
    this.ended = false;
    this.currentTime = 0;
  }
  async play() {
    this.paused = false;
    this.ended = false;
    this.dispatchEvent(new Event("playing"));
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
  removeAttribute() {
    this.src = "";
  }
}

const song = (id: string, artist: string, album: string): Song =>
  ({
    id,
    title: `歌 ${id}`,
    artist,
    album,
    duration: DURATION,
    cover: "/c.jpg",
    lyrics: "[00:00]x",
    source: "demo",
    audioUrl: `blob:http://localhost/${id}`,
  }) as Song;

const history = () => JSON.parse(localStorage.getItem("listening_history") || "{}");

async function setup() {
  vi.resetModules();
  FakeAudio.created = [];
  const { useAudioPlayer } = await import("@/hooks/useAudioPlayer");
  const { useAudioStore } = await import("@/store/audioStore");
  const { usePlayerStore } = await import("@/store/playerStore");
  const { useStatsAchievementsStore } = await import("@/store/statsAchievementsStore");
  const { useListeningJournalStore } = await import("@/store/listeningJournalStore");
  const Player = () => {
    useAudioPlayer();
    return null;
  };
  root = createRoot(document.createElement("div"));
  act(() => root?.render(<Player />));

  /** 模拟首页、可视化页等另一个用到播放器的组件：挂上再卸载。 */
  const mountAndLeaveAnotherPage = () => {
    const other = createRoot(document.createElement("div"));
    act(() => other.render(<Player />));
    act(() => other.unmount());
  };
  const audio = () => FakeAudio.created[0];
  const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(50)));
  return {
    mountAndLeaveAnotherPage,
    usePlayerStore,
    stats: () => useStatsAchievementsStore.getState().listeningStats,
    achievement: (id: string) =>
      useStatsAchievementsStore.getState().achievements.find((item) => item.id === id)!,
    journalDays: () => useListeningJournalStore.getState().days,
    events: () => Object.values(useListeningJournalStore.getState().eventsByDate).flat(),
    start: async (queue: Song[], index = 0) => {
      act(() => useAudioStore.getState().playQueue(queue, index));
      await settle();
      await settle();
      expect(audio().paused).toBe(false);
    },
    toggle: async () => {
      act(() => useAudioStore.getState().togglePlaybackIntent());
      await settle();
    },
    /** 让歌往前走 seconds 秒（真实时间），到结尾按 loop 属性回绕或触发 ended。 */
    play: async (seconds: number) => {
      for (let step = 0; step < seconds * 4; step += 1) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(250);
          const el = audio();
          if (el.paused) return;
          el.currentTime += 0.25 * el.playbackRate;
          if (el.currentTime >= el.duration) {
            if (el.loop) {
              el.currentTime = 0;
            } else {
              el.currentTime = el.duration;
              el.paused = true;
              el.ended = true;
              el.dispatchEvent(new Event("ended"));
              return;
            }
          }
          el.dispatchEvent(new Event("timeupdate"));
        });
      }
    },
  };
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  vi.useFakeTimers({ now: new Date("2026-12-23T14:00:00") });
  vi.stubGlobal("Audio", FakeAudio);
});
afterEach(() => {
  act(() => root?.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const A = song("a", "歌手甲", "专辑一");
const B = song("b", "歌手乙", "专辑二");

it("换到读不出来的歌，不留着上一首的时长", async () => {
  const player = await setup();
  await player.start([A, B]);
  await player.play(1);
  expect(player.usePlayerStore.getState().duration).toBe(DURATION);
  const audio = FakeAudio.created[0];
  audio.duration = NaN;
  audio.play = async () => void (audio.paused = false);
  await player.start([A, B], 1);
  expect(player.usePlayerStore.getState().currentSong?.id).toBe("b");
  expect(player.usePlayerStore.getState().duration).toBe(0);
});

describe("重新打开后接着上次的位置放", () => {
  const reopen = async (seconds: number) => {
    localStorage.setItem(
      "audio-store-v4",
      JSON.stringify({
        state: { currentSong: A, currentTime: seconds, duration: DURATION },
        version: 0,
      })
    );
    localStorage.setItem("player-store", JSON.stringify({ state: { currentSong: A }, version: 0 }));
    localStorage.setItem(
      "queue-store-v5",
      JSON.stringify({ state: { queue: [A, B], currentIndex: 0 }, version: 0 })
    );
    // 真实的 audio 没有文件时 readyState 是 0，load 之后才读到时长
    class LazyAudio extends FakeAudio {
      constructor() {
        super();
        this.readyState = 0;
        this.duration = NaN;
      }
      load() {
        super.load();
        this.readyState = 4;
        this.duration = DURATION;
        this.dispatchEvent(new Event("loadedmetadata"));
      }
    }
    vi.stubGlobal("Audio", LazyAudio);
    const player = await setup();
    const { hydrateStores } = await import("@/lib/bootstrapStores");
    await act(
      async () =>
        void (await hydrateStores({ owners: ["playerStore", "queueStore", "audioStore"] }))
    );
    await act(async () => void (await vi.advanceTimersByTimeAsync(3000)));
    return player;
  };
  const saved = () => JSON.parse(localStorage.getItem("audio-store-v4")!).state.currentTime;

  it("打开时停在上次的位置，不出声；点播放从那里接着放，边放边记", async () => {
    const player = await reopen(103);
    const audio = FakeAudio.created[0];
    expect(audio.paused).toBe(true);
    expect(audio.currentTime).toBe(103);
    expect(player.usePlayerStore.getState().currentTime).toBe(103);
    expect(saved()).toBe(103);

    await player.toggle();
    expect(audio.paused).toBe(false);
    expect(audio.currentTime).toBe(103);
    await player.play(10);
    expect(saved()).toBeGreaterThan(108);
  });

  it("换一首从头放，再换回来也从头放", async () => {
    const player = await reopen(103);
    const audio = FakeAudio.created[0];
    await player.start([A, B], 1);
    expect(audio.currentTime).toBe(0);
    await player.play(5);
    await player.start([A, B], 0);
    expect(audio.currentTime).toBe(0);
  });
});

describe("不开面板时的播放记录", () => {
  it("排行、听歌时长、歌手/专辑/歌曲成就都有数据，一次播放只记一次", async () => {
    const player = await setup();
    await player.start([A, B]);
    await player.play(60);
    await player.toggle();

    expect(history().a).toMatchObject({ playCount: 1, weekPlayCount: 1, monthPlayCount: 1 });
    expect(history().a.totalListenTime / 1000).toBeGreaterThanOrEqual(58);
    expect(history().a.totalListenTime / 1000).toBeLessThanOrEqual(61);

    expect(player.stats()).toMatchObject({
      totalPlayCount: 1,
      uniqueSongs: 1,
      uniqueArtists: 1,
      uniqueAlbums: 1,
    });
    expect(player.stats().totalListenTime).toBe(history().a.totalListenTime / 1000);
    expect(player.stats().dailyPlayData.at(-1)?.listenTime).toBe(player.stats().totalListenTime);
    expect(player.events()).toHaveLength(1);
    expect(player.events()[0].listenSeconds).toBe(player.stats().totalListenTime);

    expect(player.achievement("songs-1").unlocked).toBe(true);
    expect(player.achievement("artists-5").progress).toBe(1);
    expect(player.achievement("albums-5").progress).toBe(1);
    expect(player.achievement("time-3600").progress).toBe(player.stats().totalListenTime);
  });

  it("不到 5 秒不算；暂停的时间不计；暂停再继续还是同一次", async () => {
    const player = await setup();
    await player.start([A, B]);
    await player.play(3);
    await player.toggle();
    await player.play(600);
    expect(history()).toEqual({});

    await player.toggle();
    await player.play(10);
    await player.toggle();
    await player.play(30);
    await player.toggle();
    await player.play(5);
    await player.toggle();

    expect(history().a.playCount).toBe(1);
    expect(history().a.totalListenTime / 1000).toBeGreaterThanOrEqual(16);
    expect(history().a.totalListenTime / 1000).toBeLessThanOrEqual(19);
    expect(player.stats().totalPlayCount).toBe(1);
  });

  it("离开另一个用到播放器的页面后，照样记录", async () => {
    const player = await setup();
    player.mountAndLeaveAnotherPage();
    await player.start([A, B]);
    await player.play(10);
    player.mountAndLeaveAnotherPage();
    await player.play(10);
    await player.toggle();
    expect(history().a.playCount).toBe(1);
    expect(history().a.totalListenTime / 1000).toBeGreaterThanOrEqual(18);
  });

  it("时段成就按播放次数走，不跟着时长涨", async () => {
    vi.setSystemTime(new Date("2026-12-23T08:00:00"));
    const player = await setup();
    await player.start([A, B]);
    await player.play(120);
    expect(player.achievement("morning-coffee").progress).toBe(1);
    expect(player.stats().totalListenTime).toBeGreaterThan(90);
  });

  it("凌晨听的歌，统计和日记记在同一天，后续时长也加在那天", async () => {
    vi.stubEnv("TZ", "Asia/Shanghai");
    vi.setSystemTime(new Date(2026, 11, 23, 0, 30));
    const player = await setup();
    await player.start([A, B]);
    await player.play(60);
    await player.toggle();
    expect(player.stats().dailyPlayData.map((day) => day.date)).toEqual(["2026-12-23"]);
    expect(Object.keys(player.journalDays())).toEqual(["2026-12-23"]);
    expect(player.events()[0].listenSeconds).toBe(player.stats().totalListenTime);
  });

  it("播放中歌词、封面回填不会重新计时或重复计数", async () => {
    const player = await setup();
    await player.start([A, B]);
    await player.play(4);
    act(() => player.usePlayerStore.getState().updateCurrentSongLyrics("[00:01]新歌词"));
    await player.play(2);
    expect(history().a?.playCount).toBe(1);
    act(() => player.usePlayerStore.getState().updateCurrentSongCover("/new.jpg"));
    await player.play(8);
    expect(history().a.playCount).toBe(1);
    expect(player.stats().totalPlayCount).toBe(1);
  });

  it("切歌各记各的；放完再放、单曲循环每一遍都算一次", async () => {
    const player = await setup();
    await player.start([A, B]);
    await player.play(20);
    await player.start([A, B], 1);
    await player.play(10);
    await player.start([A, B], 0);
    await player.play(10);
    expect(history().a.playCount).toBe(2);
    expect(history().b.playCount).toBe(1);
    expect(player.stats()).toMatchObject({ totalPlayCount: 3, uniqueSongs: 2, uniqueArtists: 2 });

    act(() => player.usePlayerStore.setState({ loopMode: "single" }));
    await player.play(DURATION);
    expect(history().a.playCount).toBe(3);
    expect(player.events()).toHaveLength(4);
  });
});
