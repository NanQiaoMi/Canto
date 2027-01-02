import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EngraveRequest } from "@/lib/disc/engrave.worker";
import { createPlaceholderCover } from "@/utils/placeholderCover";

const storage = vi.hoisted(() => ({
  getStoredMusic: vi.fn(async () => null as { fileData: ArrayBuffer; duration?: number } | null),
  getOfflineAudio: vi.fn(async () => null),
}));
vi.mock("@/services/localMusicStorage", () => storage);

const posted: EngraveRequest[] = [];
class FakeWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  postMessage(request: EngraveRequest) {
    posted.push(request);
    const bitmap = { width: request.size, height: request.size };
    queueMicrotask(() => this.onmessage?.({ data: { id: request.id, bitmap } }));
  }
}

const size = { size: 400, gap: 4 };
const load = () => import("./discEngraver");

beforeEach(() => {
  vi.resetModules();
  posted.length = 0;
  vi.stubGlobal("Worker", FakeWorker);
});
afterEach(() => vi.unstubAllGlobals());

describe("discEngraver", () => {
  it("engraves a record once and then hands it out immediately", async () => {
    const { engraveDisc, peekDisc } = await load();
    const [first, second] = await Promise.all([
      engraveDisc({ id: "a" }, size),
      engraveDisc({ id: "a" }, size),
    ]);
    expect(first).toBe(second);
    expect(posted).toHaveLength(1);
    expect(peekDisc({ id: "a" }, size)).toBe(first);
  });

  it("lends the largest record cut from the same cover until the new size is ready", async () => {
    const { engraveDisc, peekSimilarDisc } = await load();
    const song = { id: "a", cover: createPlaceholderCover("a", "b") };
    expect(peekSimilarDisc(song)).toBeNull();
    await engraveDisc(song, { size: 120, gap: 3 });
    const large = await engraveDisc(song, size);
    await engraveDisc(song, { size: 200, gap: 3 });
    expect(peekSimilarDisc(song)).toBe(large);
    expect(peekSimilarDisc({ id: "a", title: "另一首" })).toBeNull();
    expect(peekSimilarDisc({ id: "b", cover: "https://example.com/other.jpg" })).toBeNull();
  });

  it("cuts songs without a cover from their own name, and one record per name", async () => {
    const { engraveDisc } = await load();
    const first = await engraveDisc({ id: "a", title: "甲", artist: "某人" }, size);
    const other = await engraveDisc({ id: "b", title: "乙", artist: "某人" }, size);
    const again = await engraveDisc({ id: "c", title: "甲", artist: "某人" }, size);
    expect(other).not.toBe(first);
    expect(again).toBe(first);
    expect(posted.map((request) => request.name)).toEqual(["甲\n某人", "乙\n某人"]);
  });

  it("falls back to the name when the cover cannot be read, without trying it again", async () => {
    let tries = 0;
    vi.stubGlobal(
      "Image",
      class {
        onerror?: () => void;
        set src(_: string) {
          tries += 1;
          queueMicrotask(() => this.onerror?.());
        }
      }
    );
    const { engraveDisc, peekDisc } = await load();
    const song = { id: "a", title: "甲", cover: "blob:gone" };
    const disc = await engraveDisc(song, size);
    expect(disc).not.toBeNull();
    expect(peekDisc(song, size)).toBe(disc);
    await engraveDisc(song, { size: 200, gap: 3 });
    expect(tries).toBe(1);
  });

  it("engraves again once the loudness of the song is known", async () => {
    storage.getStoredMusic.mockResolvedValueOnce({ fileData: new ArrayBuffer(8) });
    vi.stubGlobal(
      "OfflineAudioContext",
      class {
        decodeAudioData = async () => ({ getChannelData: () => new Float32Array([0, 1, 0.5]) });
      }
    );
    const { engraveDisc, listenForDisc, peekGroove } = await load();
    expect(peekGroove("a")).toBeUndefined();
    await engraveDisc({ id: "a" }, size);
    expect(posted[0].loudness).toBeNull();
    expect(await listenForDisc("a")).toBe(true);
    await engraveDisc({ id: "a" }, size);
    expect(posted[1].loudness).toBeInstanceOf(Uint8Array);
    expect(peekGroove("a")).toMatchObject({ duration: 3 / 8000 });
  });

  it("听的时候顺便量一次有多响，两个声道都给，量过的不再量", async () => {
    const stored = { fileData: new ArrayBuffer(8), duration: 200 };
    storage.getStoredMusic.mockResolvedValueOnce(stored);
    const rates: number[] = [];
    vi.stubGlobal(
      "OfflineAudioContext",
      class {
        constructor(_channels: number, _length: number, rate: number) {
          rates.push(rate);
        }
        decodeAudioData = async () => ({
          numberOfChannels: 2,
          sampleRate: 8000,
          getChannelData: () => new Float32Array([0, 1, 0.5]),
        });
      }
    );
    const sent: { channels?: Float32Array[] }[] = [];
    vi.stubGlobal(
      "Worker",
      class {
        onmessage: ((event: { data: unknown }) => void) | null = null;
        postMessage(request: { id: number; channels?: Float32Array[] }) {
          sent.push(request);
          queueMicrotask(() => this.onmessage?.({ data: { id: request.id, heard: -9.04 } }));
        }
      }
    );
    const { listenForDisc } = await load();
    const { loudnessOfSong } = await import("@/lib/audio/loudnessBook");
    await listenForDisc("weighed");
    expect(sent[0].channels).toHaveLength(2);
    expect(loudnessOfSong("weighed")).toBe(-9);
    vi.resetModules();
    storage.getStoredMusic.mockResolvedValueOnce(stored);
    await (await load()).listenForDisc("weighed");
    expect(sent).toHaveLength(1);
    storage.getStoredMusic.mockResolvedValueOnce({ ...stored, duration: 3600 });
    await (await load()).listenForDisc("an hour");
    // 头一回量得细一点；量过的、特别长的照旧省内存
    expect(rates).toEqual([16_000, 8000, 8000]);
  });

  it("does not invent sound for songs without local audio", async () => {
    vi.stubGlobal("OfflineAudioContext", class {});
    const { listenForDisc, engraveDisc, peekGroove } = await load();
    expect(await listenForDisc("online")).toBe(false);
    expect(peekGroove("online")).toBe("missing");
    storage.getStoredMusic.mockResolvedValueOnce({ fileData: new ArrayBuffer(8) });
    expect(await listenForDisc("undecodable")).toBe(false);
    expect(peekGroove("undecodable")).toBe("unreadable");
    await engraveDisc({ id: "online" }, size);
    expect(posted[0].loudness).toBeNull();
  });

  it("treats the letter tile of a song without artwork as no cover", async () => {
    const { engraveDisc } = await load();
    const plain = await engraveDisc({ id: "a" }, size);
    expect(await engraveDisc({ id: "b", cover: createPlaceholderCover("无题") }, size)).toBe(plain);
    expect(posted).toHaveLength(1);
    expect(posted[0].pixels).toBeNull();
  });

  it("prepares the next record in the size on screen, latest page first", async () => {
    const { registerStageDisc, warmStageDisc } = await load();
    await warmStageDisc({ id: "a" });
    expect(posted).toHaveLength(0);
    registerStageDisc(size);
    const leave = registerStageDisc({ size: 900, gap: 5 });
    await warmStageDisc({ id: "a" });
    expect(posted.at(-1)?.size).toBe(900);
    leave();
    await warmStageDisc({ id: "b" });
    expect(posted.at(-1)?.size).toBe(400);
  });

  it("gives up quietly where background threads are missing", async () => {
    vi.stubGlobal("Worker", undefined);
    const { engraveDisc } = await load();
    expect(await engraveDisc({ id: "a" }, size)).toBeNull();
  });
});
