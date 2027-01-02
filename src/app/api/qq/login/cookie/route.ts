import { NextRequest, NextResponse } from "next/server";
import { readQqAccount } from "@/lib/playlists/server/qqAccount";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const cookie = typeof body?.cookie === "string" ? body.cookie.trim() : "";
  if (!cookie) {
    return NextResponse.json({ loggedIn: false, message: "Cookie 不能为空" }, { status: 400 });
  }
  try {
    const account = await readQqAccount(cookie);
    if (!account) {
      const message = "QQ 音乐不认这份 Cookie，可能没复制全，或者已经过期";
      return NextResponse.json({ loggedIn: false, message }, { status: 401 });
    }
    const { userId, nickname, avatarUrl } = account;
    return NextResponse.json({ loggedIn: true, userId, nickname, avatarUrl });
  } catch (error) {
    console.warn("[api/qq/login/cookie]", error);
    const message = "QQ 音乐没有回应，过一会儿再试";
    return NextResponse.json({ loggedIn: false, message }, { status: 502 });
  }
}
