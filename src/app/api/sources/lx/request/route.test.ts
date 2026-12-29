import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";

const lookupMock = vi.hoisted(() => vi.fn());
vi.mock("node:dns/promises", () => ({ lookup: lookupMock, default: { lookup: lookupMock } }));

const fetchMock = vi.fn();
const post = (requests: unknown, headers: Record<string, string> = {}) =>
  POST(
    new NextRequest("http://localhost:3025/api/sources/lx/request", {
      method: "POST",
      headers: { "sec-fetch-site": "same-origin", ...headers },
      body: JSON.stringify({ requests }),
    })
  );
const lines = async (response: Response) =>
  (await response.text())
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
    .sort((a, b) => a.index - b.index);
const ask = (url: string, extra = {}) => ({ url, method: "GET", headers: {}, ...extra });

beforeEach(() => {
  lookupMock.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
  fetchMock.mockReset().mockImplementation(async () => new Response("ok"));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("洛雪脚本的联网中转", () => {
  it("一批里各走各的，内网地址拦下不影响其他请求", async () => {
    const response = await post([
      ask("https://api.example.com/a"),
      ask("http://127.0.0.1:3025/"),
      ask("http://192.168.1.1/"),
      ask("file:///etc/passwd"),
    ]);
    const [first, ...blocked] = await lines(response);
    expect(Buffer.from(first.response.body, "base64").toString()).toBe("ok");
    expect(blocked.every((line) => line.error)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("方法、请求体照发，连接类的头不照搬", async () => {
    await lines(
      await post([
        ask("https://api.example.com/", {
          method: "POST",
          headers: { Host: "evil", "X-Key": "1" },
          body: Buffer.from("a=1").toString("base64"),
        }),
      ])
    );
    const init = fetchMock.mock.calls[0][1];
    expect(init.method).toBe("POST");
    expect(Buffer.from(init.body).toString()).toBe("a=1");
    expect(init.headers.get("x-key")).toBe("1");
    expect(init.headers.has("host")).toBe(false);
  });

  it("跳转到内网照样拦下", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } })
    );
    const [line] = await lines(await post([ask("https://api.example.com/")]));
    expect(line.error).toBe("这个地址不能访问");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("别的网站不能借用，写错的请求退回", async () => {
    const foreign = await post([ask("https://a.com")], { "sec-fetch-site": "cross-site" });
    expect(foreign.status).toBe(403);
    expect((await post([])).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("代理软件给假地址时，查到真实地址是公网才放行", async () => {
    lookupMock.mockResolvedValue([{ address: "198.18.0.9", family: 4 }]);
    const answer = (data: string) => async (url: string | URL) =>
      String(url).includes("name=")
        ? Response.json({ Answer: String(url).endsWith("type=A") ? [{ type: 1, data }] : [] })
        : new Response("ok");
    fetchMock.mockImplementation(answer("93.184.216.34"));
    const [open] = await lines(await post([ask("https://public.example.com/")]));
    expect(open.response.statusCode).toBe(200);
    fetchMock.mockImplementation(answer("10.0.0.8"));
    const [closed] = await lines(await post([ask("https://inner.example.com/")]));
    expect(closed.error).toBe("这个地址不能访问");
  });
});
