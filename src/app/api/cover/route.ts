import { isCoverHost } from "@/lib/media/coverRelay";

const MAX_BYTES = 5 * 1024 * 1024;

/** 转一张平台封面，让网页能读它的颜色。只认音乐平台的图床，不跟着跳转走 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url).searchParams.get("url") ?? "";
  if (!isCoverHost(url)) return new Response("只能取音乐平台的封面", { status: 400 });
  try {
    const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(6000) });
    const type = response.headers.get("content-type") ?? "";
    const isPicture = /^image\/(jpeg|png|webp|gif)/.test(type);
    if (!response.ok || !isPicture) return new Response("平台没有给出图片", { status: 502 });
    if (Number(response.headers.get("content-length")) > MAX_BYTES) {
      return new Response("图片太大", { status: 502 });
    }
    const body = await response.arrayBuffer();
    if (body.byteLength > MAX_BYTES) return new Response("图片太大", { status: 502 });
    return new Response(body, {
      headers: {
        "content-type": type,
        "cache-control": "public, max-age=604800",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return new Response("没有连上平台", { status: 502 });
  }
}
