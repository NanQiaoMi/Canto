import { describe, expect, it, vi } from "vitest";
import { buildLxMusicInfo, planLxQualities } from "./musicInfo";
import { raceStaggered } from "./race";
import { parseLxScriptMeta } from "./scriptMeta";
import { keepSongSource, makeLxSongId, parseLxSongRef } from "./songId";

describe("歌曲编号", () => {
  it("平台写在编号里，存盘后还能认出来", () => {
    const id = makeLxSongId("kg", "HASH", "12");
    expect(parseLxSongRef(id, "lx_custom")).toEqual({ platform: "kg", id: "HASH", extra: "12" });
    expect(parseLxSongRef("186016", "netease")?.platform).toBe("wy");
    expect(parseLxSongRef("228908", "kuwo")?.platform).toBe("kw");
  });

  it("旧的洛雪歌曲按编号样子判断，认不出就不猜", () => {
    expect(parseLxSongRef("0039MnYb0qxYhV", "lx_custom")?.platform).toBe("tx");
    expect(parseLxSongRef("B3A52A7A958BF0AED0EBFBA2E9A818B7", "lx_custom")?.platform).toBe("kg");
    expect(parseLxSongRef("lx-1700000000", "lx_custom")).toBeNull();
    expect(parseLxSongRef("abc", "local")).toBeNull();
  });

  it("用洛雪放网易云的歌，来源仍是网易云", () => {
    expect(keepSongSource("kuwo", "lx_custom")).toBe("kuwo");
    expect(keepSongSource("local", "lx_custom")).toBe("lx_custom");
    expect(keepSongSource("netease", "kuwo")).toBe("kuwo");
  });
});

describe("音质", () => {
  const sources = (qualitys: string[]) => ({ kw: { actions: ["musicUrl"], qualitys } });
  it("从想要的往下降，只问脚本支持的", () => {
    expect(planLxQualities("hires", "kw", null)).toEqual(["flac24bit", "flac", "320k", "128k"]);
    expect(planLxQualities("flac", "kw", sources(["128k", "320k"]))).toEqual(["320k", "128k"]);
    expect(planLxQualities("128k", "kw", sources(["flac"]))).toEqual(["flac"]);
  });
});

it("歌曲信息按洛雪的字段名给", () => {
  const song = { id: "x", title: "晴天", artist: "甲/乙", duration: 269, source: "kugou" };
  const info = buildLxMusicInfo({ platform: "kg", id: "HASH", extra: "9" }, song);
  expect(info).toMatchObject({ singer: "甲、乙", interval: "04:29", hash: "HASH", albumId: "9" });
});

it("读脚本开头的说明", () => {
  const meta = parseLxScriptMeta("/*!\r\n * @name 某音源\r\n * @version v1.2\r\n */\nlet a;");
  expect(meta).toMatchObject({ name: "某音源", version: "v1.2", author: "" });
});

describe("错开启动", () => {
  it("第一个失败马上换下一个，成功后其余收到取消", async () => {
    const third = vi.fn(async () => "c");
    let signal!: AbortSignal;
    const result = await raceStaggered(
      [
        async () => null,
        async (s) => {
          signal = s;
          return "b";
        },
        third,
      ],
      1000
    );
    expect(result).toBe("b");
    expect(signal.aborted).toBe(true);
    expect(third).not.toHaveBeenCalled();
  });

  it("前一个一直没动静时不被拖住，全部失败返回 null", async () => {
    const hang = () => new Promise<null>(() => {});
    expect(await raceStaggered([hang, async () => "b"], 5)).toBe("b");
    const boom = async () => {
      throw new Error("x");
    };
    expect(await raceStaggered([boom, async () => null], 5)).toBeNull();
  });
});
