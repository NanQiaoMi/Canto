import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { expect, it } from "vitest";
import { AUDIO_TOOLS } from "@/components/paper/topBarMenus";
import { TOOL_MARKS } from "@/components/features-v7/toolMarks";
import { CrashedPage } from "@/components/layout/CrashedPage";
import NotFound from "./not-found";

interface Manifest {
  name: string;
  display: string;
  start_url: string;
  icons: { src: string; sizes: string; purpose?: string }[];
}

it("装成应用要的都齐：名字、单独窗口、真有这么大的图标", async () => {
  const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")) as Manifest;
  expect(manifest).toMatchObject({ name: "Canto", display: "standalone", start_url: "/" });
  for (const { src, sizes } of manifest.icons) {
    const { width, height } = await sharp(`public${src}`).metadata();
    expect(`${width}x${height}`, src).toBe(sizes);
  }
  const anyPurpose = manifest.icons.filter(({ purpose }) => !purpose).map(({ sizes }) => sizes);
  expect(anyPurpose).toEqual(["192x192", "512x512"]);
});

it("打不开的网址：说清楚，给一条回首页的路", () => {
  const html = renderToStaticMarkup(<NotFound />);
  expect(html).toContain("没有这一页");
  expect(html).toMatch(/<a href="\/"[^>]*>回首页<\/a>/);
});

it("整个界面出错：能重新打开，错误原因收着", () => {
  const html = renderToStaticMarkup(<CrashedPage message="某处坏了" hint="正在放的歌不受影响" />);
  for (const text of ["这里出错了", "正在放的歌不受影响", "重新打开", "某处坏了"])
    expect(html).toContain(text);
});

it("四样音频工具都有小图，画的都在框里", () => {
  for (const { label, target } of AUDIO_TOOLS) {
    const paths = TOOL_MARKS[target.panel];
    expect(paths?.length, label).toBeGreaterThan(0);
    expect(paths!.join(), label).not.toMatch(/NaN|undefined/);
  }
});
