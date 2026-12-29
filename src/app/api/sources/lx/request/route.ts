import { NextRequest, NextResponse } from "next/server";
import { LX_MAX_BATCH, type LxRelayLine } from "@/lib/sources/lx/protocol";
import { LxRelayError, parseRelayRequest, relayLxRequest } from "@/lib/sources/lx/server/relay";
import { isSameOriginRequest } from "@/lib/sources/lx/server/sameOrigin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_REQUEST_CHARS = 4 * 1024 * 1024;

function readBatch(text: string): unknown[] | null {
  try {
    const requests = (JSON.parse(text) as { requests?: unknown }).requests;
    const valid = Array.isArray(requests) && requests.length > 0 && requests.length <= LX_MAX_BATCH;
    return valid ? requests : null;
  } catch {
    return null;
  }
}

async function runOne(index: number, input: unknown, signal: AbortSignal): Promise<LxRelayLine> {
  try {
    return { index, response: await relayLxRequest(parseRelayRequest(input), signal) };
  } catch (error) {
    if (error instanceof LxRelayError) return { index, error: error.message };
    console.error("[/api/sources/lx/request]", error);
    return { index, error: "中转出错" };
  }
}

/** 洛雪脚本的网络请求出口，只给本站页面用。一次收一批，每完成一个就回一行 JSON。 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ message: "只能从本站使用" }, { status: 403 });
  }
  const text = await request.text();
  const batch = text.length <= MAX_REQUEST_CHARS ? readBatch(text) : null;
  if (!batch) return NextResponse.json({ message: "请求写得不对" }, { status: 400 });

  const cancel = new AbortController();
  const signal = AbortSignal.any([request.signal, cancel.signal]);
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      await Promise.all(
        batch.map(async (input, index) => {
          const line = await runOne(index, input, signal);
          if (!signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
        })
      );
      if (!signal.aborted) controller.close();
    },
    cancel: () => cancel.abort(),
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
