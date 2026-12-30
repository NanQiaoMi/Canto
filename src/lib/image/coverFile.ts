/** 封面最多存这么大，再大屏幕上也看不出来，只是占地方 */
const SIDE = 800;

/** 把一张图片裁成正方形、缩小，变成能存进曲库的封面 */
export async function readCoverFile(file: Blob): Promise<string> {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw new Error("这张图片打不开，换一张 JPG 或 PNG 试试");
  const crop = Math.min(image.width, image.height);
  const side = Math.min(SIDE, crop);
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("浏览器没能处理这张图片，刷新页面再试");
  // 透明的地方垫白，不然存成 JPG 会变黑
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, side, side);
  pen.imageSmoothingQuality = "high";
  pen.drawImage(
    image,
    (image.width - crop) / 2,
    (image.height - crop) / 2,
    crop,
    crop,
    0,
    0,
    side,
    side
  );
  image.close();
  return canvas.toDataURL("image/jpeg", 0.88);
}

/** 网上找来的封面存一份在本机，断网也看得到；网站不让存就只记地址 */
export async function keepCover(url: string): Promise<string> {
  try {
    const response = await fetch(url);
    return response.ok ? await readCoverFile(await response.blob()) : url;
  } catch {
    return url;
  }
}
