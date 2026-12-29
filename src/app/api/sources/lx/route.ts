import { NextRequest, NextResponse } from "next/server";
import { LxRelayError, relayLxRequest } from "@/lib/sources/lx/server/relay";
import { isSameOriginRequest } from "@/lib/sources/lx/server/sameOrigin";

const DOWNLOAD_TIMEOUT_MS = 12_000;

/** 按网址下载一个洛雪脚本；和脚本自己的请求走同一套地址检查，不能指向本机和内网。 */
export async function GET(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ code: 403, message: "只能从本站使用" }, { status: 403 });
  }
  const url = new URL(request.url).searchParams.get("url");
  if (!url) return NextResponse.json({ code: 400, message: "没有填网址" }, { status: 400 });

  try {
    const response = await relayLxRequest(
      { url, method: "GET", headers: {}, body: null, timeout: DOWNLOAD_TIMEOUT_MS },
      request.signal
    );
    if (response.statusCode !== 200) {
      const message = `对方返回 ${response.statusCode}`;
      return NextResponse.json({ code: response.statusCode, message }, { status: 502 });
    }
    const content = Buffer.from(response.body, "base64").toString("utf-8");
    if (/^\s*<(!doctype|html)/i.test(content)) {
      const message = "这个网址是网页，不是脚本文件";
      return NextResponse.json({ code: 415, message }, { status: 502 });
    }
    return NextResponse.json({ code: 200, url, size: content.length, content });
  } catch (error) {
    const known = error instanceof LxRelayError;
    if (!known) console.error("[/api/sources/lx]", error);
    return NextResponse.json(
      { code: known ? error.status : 500, message: known ? error.message : "下载脚本时出错" },
      { status: known ? error.status : 500 }
    );
  }
}
