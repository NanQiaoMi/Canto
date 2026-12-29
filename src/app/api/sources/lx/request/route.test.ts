import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { LxRelayLine } from "@/lib/sources/lx/protocol";
import { GET, POST } from "./route";

const lookupMock = vi.hoisted(() => vi.fn());
vi.mock("node:dns/promises", () => ({ lookup: lookupMock, default: { lookup: lookupMock } }));

const fetchMock = vi.fn();
const URL_BASE = "http://localhost:3025/api/sources/lx/request";
const SAME_ORIGIN = { "sec-fetch-site": "same-origin" };
let sequence = 0;

const submit = (command: unknown, headers: Record<string, string> = SAME_ORIGIN) =>
  POST(new NextRequest(URL_BASE, { method: "POST", headers, body: JSON.stringify(command) }));

/** 打开一条通道，之后逐行读结果 */
async function openChannel() {
  const channel = `test-channel-${++sequence}-${"x".repeat(12)}`;
  const controller = new AbortController();
  const response = await GET(
    new NextRequest(`${URL_BASE}?channel=${channel}`, {
      headers: SAME_ORIGIN,
      signal: controller.signal,
    })
  );
  const reader = response.body!.getReader();
  const read = async (): Promise<LxRelayLine> =>
    JSON.parse(new TextDecoder().decode((await reader.read()).value));
  expect(await read()).toEqual({ id: 0 });
  return { channel, read, close: () => controller.abort() };
}

async function relay(inputs: unknown[]): Promise<LxRelayLine[]> {
  const { channel, read, close } = await openChannel();
  const requests = inputs.map((request, index) => ({ id: index + 1, request }));
  expect((await submit({ channel, requests, cancel: [] })).status).toBe(202);
  const lines: LxRelayLine[] = [];
  while (lines.length < inputs.length) lines.push(await read());
  close();
  return lines.sort((x, y) => x.id - y.id);
}
const ask = (url: string, extra = {}) => ({ url, method: "GET", headers: {}, ...extra });

beforeEach(() => {
  lookupMock.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
  fetchMock.mockReset().mockImplementation(async () => new Response("ok"));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("洛雪脚本的联网中转", () => {
  it("一批里各走各的，内网地址拦下不影响其他请求", async () => {
    const [first, ...blocked] = await relay([
      ask("https://api.example.com/a"),
      ask("http://127.0.0.1:3025/"),
      ask("http://192.168.1.1/"),
      ask("file:///etc/passwd"),
    ]);
    expect(Buffer.from(first.response!.body, "base64").toString()).toBe("ok");
    expect(blocked.every((line) => line.error)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("方法、请求体照发，连接类的头不照搬", async () => {
    await relay([
      ask("https://api.example.com/", {
        method: "POST",
        headers: { Host: "evil", "X-Key": "1" },
        body: Buffer.from("a=1").toString("base64"),
      }),
    ]);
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
    const [line] = await relay([ask("https://api.example.com/")]);
    expect(line.error).toBe("这个地址不能访问");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("别的网站不能借用，写错的请求退回", async () => {
    const command = { channel: "whatever-channel-id", requests: [], cancel: [] };
    expect((await submit(command, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await submit({ channel: "x" })).status).toBe(400);
    expect((await submit(command)).status).toBe(410);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("先完成的先回来；取消的不再回，也真的断开", async () => {
    let stopped = false;
    fetchMock.mockImplementation((url: string | URL, init: RequestInit) =>
      String(url).includes("slow")
        ? new Promise((_, reject) =>
            init.signal?.addEventListener("abort", () => {
              stopped = true;
              reject(new Error("aborted"));
            })
          )
        : Promise.resolve(new Response("ok"))
    );
    const { channel, read, close } = await openChannel();
    const requests = [
      { id: 1, request: ask("https://slow.example.com/") },
      { id: 2, request: ask("https://fast.example.com/") },
    ];
    await submit({ channel, requests, cancel: [] });
    expect((await read()).id).toBe(2);
    const later = [{ id: 3, request: ask("https://fast.example.com/") }];
    await submit({ channel, requests: later, cancel: [1] });
    expect((await read()).id).toBe(3);
    expect(stopped).toBe(true);
    close();
    expect((await submit({ channel, requests: [], cancel: [] })).status).toBe(410);
  });

  it("代理软件给假地址时，查到真实地址是公网才放行", async () => {
    lookupMock.mockResolvedValue([{ address: "198.18.0.9", family: 4 }]);
    const answer = (data: string) => async (url: string | URL) =>
      String(url).includes("name=")
        ? Response.json({ Answer: String(url).endsWith("type=A") ? [{ type: 1, data }] : [] })
        : new Response("ok");
    fetchMock.mockImplementation(answer("93.184.216.34"));
    const [open] = await relay([ask("https://public.example.com/")]);
    expect(open.response?.statusCode).toBe(200);
    fetchMock.mockImplementation(answer("10.0.0.8"));
    const [closed] = await relay([ask("https://inner.example.com/")]);
    expect(closed.error).toBe("这个地址不能访问");
  });
});
