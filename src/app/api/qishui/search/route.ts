/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const keywords = searchParams.get("keywords") || searchParams.get("s") || "";
  const limit = parseInt(searchParams.get("limit") || "20", 10);

  if (!keywords.trim()) {
    return NextResponse.json({ songs: [], code: 200, count: 0, source: "qishui" });
  }

  const encoded = encodeURIComponent(keywords.trim());
  // 汽水/抖音公开热歌搜索开放端点代理
  const qishuiUrl = `https://music.douyin.com/qishui/search?keyword=${encoded}&limit=${limit}`;

  try {
    const res = await fetch(qishuiUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
      },
      next: { revalidate: 300 },
    });

    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.data?.list) {
        const songs = data.data.list.map((item: any) => ({
          id: String(item.id || item.mid || `qs-${Math.random().toString(36).slice(2, 8)}`),
          title: item.title || item.name || "未知曲目",
          artist: item.artist || item.author || "抖音新声",
          album: item.album || "汽水热歌榜",
          duration: item.duration || 180,
          cover: item.cover || "/default-cover.svg",
          source: "qishui",
          audioUrl: item.audioUrl || item.playUrl || "",
          format: "mp3",
        }));
        return NextResponse.json({ songs, code: 200, count: songs.length, source: "qishui" });
      }
    }
  } catch (err) {
    console.warn("[api/qishui/search] Live proxy fallback:", err);
  }

  // 搜不到就是没有，不拿编出来的歌充数
  return NextResponse.json({ songs: [], code: 200, count: 0, source: "qishui" });
}
