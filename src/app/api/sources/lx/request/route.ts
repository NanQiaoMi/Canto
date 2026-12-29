import { NextRequest, NextResponse } from "next/server";
import { LX_MAX_BATCH, type LxRelayCommand, type LxRelayLine } from "@/lib/sources/lx/protocol";
import { LxRelayError, parseRelayRequest, relayLxRequest } from "@/lib/sources/lx/server/relay";
import { isSameOriginRequest } from "@/lib/sources/lx/server/sameOrigin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_REQUEST_CHARS = 4 * 1024 * 1024;
const MAX_CHANNELS = 32;
const MAX_IN_FLIGHT = 240;
const CHANNEL_ID = /^[\w-]{16,64}$/;

interface Channel {
  write: (line: LxRelayLine) => void;
  running: Map<number, AbortController>;
}

/** 通道只活在这个进程里，页面断开就清掉 */
const channels = new Map<string, Channel>();

const refuse = (message: string, status: number) => NextResponse.json({ message }, { status });

/** 打开一条通道：之后所有请求的结果都从这里一行一行回来，谁先完成谁先到。 */
export async function GET(request: NextRequest) {
  if (!isSameOriginRequest(request)) return refuse("只能从本站使用", 403);
  const id = new URL(request.url).searchParams.get("channel") ?? "";
  if (!CHANNEL_ID.test(id) || channels.has(id)) return refuse("请求写得不对", 400);
  if (channels.size >= MAX_CHANNELS) return refuse("同时打开的页面太多", 503);

  const running = new Map<number, AbortController>();
  const close = () => {
    channels.delete(id);
    running.forEach((controller) => controller.abort());
    running.clear();
  };
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (line: LxRelayLine) => {
        if (channels.has(id)) controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      };
      channels.set(id, { write, running });
      write({ id: 0 });
    },
    cancel: close,
  });
  request.signal.addEventListener("abort", close, { once: true });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
    },
  });
}

async function run(channel: Channel, id: number, input: unknown): Promise<void> {
  const controller = new AbortController();
  channel.running.set(id, controller);
  let line: LxRelayLine;
  try {
    line = { id, response: await relayLxRequest(parseRelayRequest(input), controller.signal) };
  } catch (error) {
    if (!(error instanceof LxRelayError)) console.error("[/api/sources/lx/request]", error);
    line = { id, error: error instanceof LxRelayError ? error.message : "中转出错" };
  }
  channel.running.delete(id);
  if (!controller.signal.aborted) channel.write(line);
}

/** 提交或取消请求，立刻返回；结果从通道回来。 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return refuse("只能从本站使用", 403);
  const text = await request.text();
  let command: Partial<LxRelayCommand>;
  try {
    command = text.length <= MAX_REQUEST_CHARS ? JSON.parse(text) : {};
  } catch {
    command = {};
  }
  const { requests, cancel } = command ?? {};
  if (!Array.isArray(requests) || !Array.isArray(cancel) || requests.length > LX_MAX_BATCH) {
    return refuse("请求写得不对", 400);
  }
  const channel = channels.get(String(command.channel));
  if (!channel) return refuse("通道已经关闭", 410);

  for (const id of cancel) channel.running.get(id)?.abort();
  for (const item of requests) {
    if (!Number.isInteger(item?.id) || item.id <= 0) continue;
    if (channel.running.size >= MAX_IN_FLIGHT) {
      channel.write({ id: item.id, error: "同时进行的请求太多" });
    } else void run(channel, item.id, item.request);
  }
  return new Response(null, { status: 202 });
}
