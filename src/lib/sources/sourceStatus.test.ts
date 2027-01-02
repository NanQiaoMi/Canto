import { describe, expect, it } from "vitest";
import { DEFAULT_SOURCES } from "@/store/sourceConfig/helpers";
import type { SourceHealthStatus } from "@/types/sourceConfig";
import { platformStatus, scriptStatus } from "./sourceStatus";

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;
const qq = (health: Partial<SourceHealthStatus>, enabled = true) => ({
  ...DEFAULT_SOURCES.qq,
  enabled,
  health: { status: "untested" as const, latencyMs: 0, lastChecked: NOW, ...health },
});
const say = (source: ReturnType<typeof qq>, isLoggedIn = true) =>
  platformStatus(source, isLoggedIn, false, NOW).text;

describe("来源现在能不能用", () => {
  it("要登录、关着、没试过都照实说", () => {
    expect(say(qq({ status: "normal" }), false)).toBe("要登录");
    expect(say(qq({ status: "normal" }, false))).toBe("关着，搜歌时不去找");
    expect(say(qq({}))).toBe("登录好了，还没试过连接");
  });

  it("能用时写多久连上，隔了几天的结果写明是哪天的", () => {
    expect(say(qq({ status: "normal", latencyMs: 120 }))).toBe("能用，120 毫秒");
    expect(say(qq({ status: "normal", latencyMs: 120, lastChecked: NOW - 3 * DAY }))).toBe(
      "能用，120 毫秒，3 天前试的"
    );
    expect(say(qq({ status: "degraded", latencyMs: 900, message: "连得上" }))).toBe(
      "能用，有点慢，900 毫秒"
    );
  });

  it("连不上时写原因，以前存下的行话也翻成人话", () => {
    expect(say(qq({ status: "error", message: "4 秒没有回应" }))).toBe("连不上，4 秒没有回应");
    expect(say(qq({ status: "error", message: "连接超时 (>4000ms)" }))).toBe(
      "连不上，4 秒没有回应"
    );
    expect(say(qq({ status: "error", message: "网络请求失败" }))).toBe("连不上，网络不通");
    expect(say(qq({ status: "degraded", message: "响应异常 (HTTP 403)" }))).toBe(
      "连不上，它返回错误 403"
    );
  });

  it("汽水说明为什么接不上，本地音乐一直能放", () => {
    expect(platformStatus(DEFAULT_SOURCES.qishui, false, false, NOW).text).toContain("还接不上");
    expect(platformStatus(DEFAULT_SOURCES.local, true, true, NOW).tone).toBe("ok");
  });

  it("洛雪脚本：没试过、正在试、部分能用、连不上", () => {
    const item = (ok: boolean) => ({
      platform: "wy" as const,
      ok,
      message: ok ? "能用" : "超时",
      latencyMs: 1,
    });
    expect(scriptStatus(false, null).text).toBe("还没试过");
    expect(scriptStatus(true, null).text).toBe("正在试");
    expect(
      scriptStatus(false, { success: true, message: "", platforms: [item(true), item(false)] }).text
    ).toBe("能用，1 个平台连得上");
    expect(
      scriptStatus(false, { success: false, message: "脚本内容是空的", platforms: [] })
    ).toEqual({ tone: "bad", text: "连不上，脚本内容是空的" });
  });
});
