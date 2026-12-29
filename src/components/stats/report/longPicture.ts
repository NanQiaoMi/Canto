import { getFontEmbedCSS, toCanvas } from "html-to-image";

/** 有的手机画布最多 1677 万像素，超过就画不出来 */
const MAX_PIXELS = 16_000_000;

const SVG_LOOKS = [
  "fill",
  "stroke",
  "stroke-width",
  "stroke-dasharray",
  "font-size",
  "font-weight",
];

/** 转图片的库不认样式表给 svg 里面上的颜色，先写到每根线自己身上 */
function settleSvg(page: HTMLElement): void {
  for (const shape of page.querySelectorAll<SVGElement>("svg *")) {
    const looks = getComputedStyle(shape);
    const values = SVG_LOOKS.map((name) => [name, looks.getPropertyValue(name)]);
    values.forEach(([name, value]) => shape.style.setProperty(name, value));
  }
}

/** 把几页从上到下拼成一张长图。一页一页画，省内存 */
export async function drawLongPicture(pages: HTMLElement[]): Promise<Blob> {
  const images = pages.flatMap((page) => [...page.querySelectorAll("img")]);
  await Promise.all(images.map((image) => image.decode()));
  pages.forEach(settleSvg);
  const width = pages[0].offsetWidth;
  const heights = pages.map((page) => page.offsetHeight);
  const height = heights.reduce((total, value) => total + value, 0);
  const pixelRatio = Math.min(1, Math.sqrt(MAX_PIXELS / (width * height)));

  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(width * pixelRatio);
  canvas.height = Math.floor(height * pixelRatio);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas unavailable");

  const fontEmbedCSS = await getFontEmbedCSS(pages[0]);
  let top = 0;
  for (const [index, page] of pages.entries()) {
    const drawn = await toCanvas(page, { pixelRatio, fontEmbedCSS });
    context.drawImage(drawn, 0, Math.round(top * pixelRatio));
    top += heights[index];
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("picture failed"))),
      "image/png"
    );
  });
}
