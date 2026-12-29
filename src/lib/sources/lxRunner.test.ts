import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LXCustomScript } from "@/types/sourceConfig";
import type { LxSessionInfo } from "./lx/protocol";
import { LXRunner } from "./lxRunner";

const host = vi.hoisted(() => ({
  ready: Promise.resolve() as unknown,
  updateNotice: "",
  callAction: vi.fn(),
  callExport: vi.fn(),
}));
vi.mock("./lx/scriptHost", () => ({
  getLxScriptHost: () => host,
  closeLxScriptHost: vi.fn(),
}));

const script: LXCustomScript = {
  id: "s",
  name: "测试",
  author: "",
  version: "1",
  description: "",
  scriptContent: "code",
  enabled: true,
  lastUpdated: 0,
  supportedActions: ["songUrl"],
};
const song = { id: "lx:kw:1", title: "晴天", artist: "周杰伦", duration: 269, source: "lx_custom" };

const becomeReady = (info: Partial<LxSessionInfo>) => {
  host.ready = Promise.resolve({
    sources: { kw: { actions: ["musicUrl"], qualitys: ["128k", "320k"] } },
    hasRequestHandler: true,
    exportNames: [],
    ...info,
  });
};
const audio = (status = 206, type = "audio/mpeg") =>
  new Response("ab", { status, headers: { "content-type": type } });

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn(async () => audio());
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  host.callAction.mockReset();
  host.callExport.mockReset();
  host.updateNotice = "";
  becomeReady({});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("LXRunner.getMusicUrl", () => {
  it("高音质拿不到就降一档，告诉调用方实际是哪一档", async () => {
    host.callAction.mockRejectedValueOnce(new Error("no 320k"));
    host.callAction.mockResolvedValueOnce("https://cdn.example/a.mp3");
    const result = await LXRunner.getMusicUrl(script, song, "flac");
    expect(result).toEqual({ url: "https://cdn.example/a.mp3", quality: "128k" });
    expect(host.callAction.mock.calls.map(([call]) => call.info.type)).toEqual(["320k", "128k"]);
    expect(host.callAction.mock.calls[0][0]).toMatchObject({ source: "kw", action: "musicUrl" });
  });

  it("给的链接打不开或不是音频，就当没拿到", async () => {
    host.callAction.mockResolvedValue("https://cdn.example/a.mp3");
    fetchMock.mockImplementation(async () => audio(403));
    expect(await LXRunner.getMusicUrl(script, song, "128k")).toBeNull();
    fetchMock.mockImplementation(async () => audio(200, "text/html"));
    expect(await LXRunner.getMusicUrl(script, song, "128k")).toBeNull();
  });

  it("脚本不支持这个平台、或脚本关着时不去打扰它", async () => {
    const other = { ...song, id: "lx:mg:1" };
    expect(await LXRunner.getMusicUrl(script, other)).toBeNull();
    expect(await LXRunner.getMusicUrl({ ...script, enabled: false }, song)).toBeNull();
    expect(host.callAction).not.toHaveBeenCalled();
  });
});

describe("LXRunner.checkScript", () => {
  it("真的要一次链接，才说能用", async () => {
    host.callAction.mockResolvedValue("https://cdn.example/a.mp3");
    const result = await LXRunner.checkScript("s", "code");
    expect(result).toMatchObject({ success: true, message: "连上了，酷我能用" });
  });

  it("服务器给不出链接时说清原因，并带上作者的提醒", async () => {
    host.callAction.mockRejectedValue(new Error("卡密无效"));
    host.updateNotice = "请更新到 v9";
    const result = await LXRunner.checkScript("s", "code");
    expect(result.success).toBe(false);
    expect(result.message).toContain("请更新到 v9");
    expect(result.platforms[0].message).toBe("卡密无效");
  });

  it("运行出错时报告异常", async () => {
    host.ready = Promise.reject(new Error("Unexpected token"));
    const result = await LXRunner.checkScript("s", "code");
    expect(result.message).toContain("异常");
  });
});

describe("LXRunner.search", () => {
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });

  it("优先用脚本自带的搜索，空结果也算数", async () => {
    becomeReady({ exportNames: ["search"] });
    host.callExport.mockResolvedValueOnce([{ id: "1", title: "七里香", artist: "周杰伦" }]);
    const [found] = await LXRunner.search(script, "七里香");
    expect(found).toMatchObject({ id: "1", title: "七里香", source: "lx_custom" });
    host.callExport.mockResolvedValueOnce([]);
    expect(await LXRunner.search(script, "没有")).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("只搜脚本支持的平台，同名同歌手只留一首", async () => {
    const twin = { ...song, id: "lx:kg:2" };
    fetchMock.mockResolvedValue(json({ results: { kw: [song], kg: [twin] } }));
    expect(await LXRunner.search(script, "晴天")).toEqual([song]);
    expect(String(fetchMock.mock.calls[0][0])).toContain("platforms=kw");
  });

  it("脚本迟迟没准备好，就先搜全部平台", async () => {
    vi.useFakeTimers();
    try {
      host.ready = new Promise(() => {});
      fetchMock.mockResolvedValue(Response.json({ results: { kw: [song] } }));
      const found = LXRunner.search(script, "晴天");
      await vi.advanceTimersByTimeAsync(2_500);
      expect(await found).toEqual([song]);
      expect(String(fetchMock.mock.calls[0][0])).not.toContain("platforms=");
    } finally {
      vi.useRealTimers();
    }
  });

  it("搜索整体失败时抛出，不假装没有结果", async () => {
    fetchMock.mockResolvedValue(json({}, 502));
    await expect(LXRunner.search(script, "晴天")).rejects.toThrow("502");
  });
});
