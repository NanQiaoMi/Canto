import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { LxRelayCommand, LxRelayLine } from "./protocol";

const REQUEST = { url: "https://a", method: "GET", headers: {}, body: null, timeout: 1000 };
const REPLY = { statusCode: 200, statusMessage: "", headers: {}, body: "" };
const live = () => new AbortController().signal;
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

let opened = 0;
let commands: LxRelayCommand[] = [];
let write: (line: LxRelayLine) => void;
let relayLxHttp: typeof import("./httpChannel").relayLxHttp;

beforeEach(async () => {
  opened = 0;
  commands = [];
  vi.resetModules();
  ({ relayLxHttp } = await import("./httpChannel"));
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    if (init.method === "POST") {
      commands.push(JSON.parse(String(init.body)));
      return new Response(null, { status: 202 });
    }
    opened += 1;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        write = (line) => controller.enqueue(new TextEncoder().encode(`${JSON.stringify(line)}\n`));
        write({ id: 0 });
      },
    });
    return new Response(body);
  });
});
afterEach(() => vi.unstubAllGlobals());

it("多个请求共用一条连接，慢的不挡快的", async () => {
  const slow = relayLxHttp(REQUEST, live());
  const fast = relayLxHttp(REQUEST, live());
  await settle();
  expect(commands[0].requests.map((item) => item.id)).toEqual([1, 2]);
  write({ id: 2, response: REPLY });
  expect(await fast).toEqual(REPLY);
  const next = relayLxHttp(REQUEST, live());
  await settle();
  write({ id: 3, error: "连不上服务器" });
  await expect(next).rejects.toThrow("连不上服务器");
  write({ id: 1, response: REPLY });
  await slow;
  expect(opened).toBe(1);
});

it("取消后马上放手，并通知服务端断开；没发出去的就不发了", async () => {
  const sent = new AbortController();
  const first = relayLxHttp(REQUEST, sent.signal);
  await settle();
  sent.abort();
  await expect(first).rejects.toThrow();
  const unsent = new AbortController();
  const second = relayLxHttp(REQUEST, unsent.signal);
  unsent.abort();
  await expect(second).rejects.toThrow();
  await settle();
  expect(commands).toHaveLength(2);
  expect(commands[1]).toMatchObject({ requests: [], cancel: [1] });
});
