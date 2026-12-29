import { NextRequest, NextResponse } from "next/server";
import { LX_PLATFORMS, type LxPlatform } from "@/lib/sources/lx/protocol";
import { searchLxPlatform } from "@/lib/sources/lx/server/search";
import { isSameOriginRequest } from "@/lib/sources/lx/server/sameOrigin";

export const dynamic = "force-dynamic";

/** 洛雪源的公开搜索：?keywords=&platforms=kw,wy&limit= */
export async function GET(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ message: "只能从本站使用" }, { status: 403 });
  }
  const params = request.nextUrl.searchParams;
  const keyword = (params.get("keywords") ?? "").trim().slice(0, 100);
  const limit = Math.min(Math.max(Number(params.get("limit")) || 20, 1), 50);
  const wanted = (params.get("platforms") ?? "").split(",").filter(Boolean);
  const platforms = LX_PLATFORMS.filter((id) => wanted.length === 0 || wanted.includes(id));
  if (!keyword) return NextResponse.json({ results: {}, failed: [] });

  const results: Partial<Record<LxPlatform, unknown>> = {};
  const failed: LxPlatform[] = [];
  await Promise.all(
    platforms.map(async (platform) => {
      try {
        results[platform] = await searchLxPlatform(platform, keyword, limit);
      } catch (error) {
        failed.push(platform);
        console.warn(`[lx/search] ${platform}:`, error instanceof Error ? error.message : error);
      }
    })
  );
  const status = failed.length === platforms.length ? 502 : 200;
  return NextResponse.json({ results, failed }, { status });
}
