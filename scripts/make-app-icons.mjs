// 从 public/logo.svg 生成装成应用时用的图标；改了标志以后跑一次：node scripts/make-app-icons.mjs
import { Buffer } from "node:buffer";
import { readFileSync } from "node:fs";
import sharp from "sharp";

const logo = readFileSync("public/logo.svg", "utf8");
// 系统自己会裁圆角的两种，底色要铺满
const square = logo.replace('rx="22"', 'rx="0"');

const draw = (svg, size, name) =>
  sharp(Buffer.from(svg), { density: 300 })
    .resize(size, size)
    .png({ compressionLevel: 9, palette: true })
    .toFile(`public/icons/${name}.png`);

await Promise.all([
  draw(logo, 192, "canto-192"),
  draw(logo, 512, "canto-512"),
  draw(square, 512, "canto-maskable-512"),
  draw(square, 180, "canto-touch-180"),
]);
