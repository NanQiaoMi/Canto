/** 示例歌的封面：自己画的刻线，和页面放在一起，不去外面的网站取 */
export const DEMO_COVERS = {
  qingtian: "/demo-covers/qingtian.svg",
  qilixiang: "/demo-covers/qilixiang.svg",
  qifengle: "/demo-covers/qifengle.svg",
  daoxiang: "/demo-covers/daoxiang.svg",
} as const;

/** 以前示例歌用的是国外图片网站上的这几张，可能还存在「喜欢」或听歌记录里 */
const OLD_PHOTOS: Record<string, string> = {
  "photo-1514525253161-7a46d19cd819": DEMO_COVERS.qingtian,
  "photo-1493225457124-a3eb161ffa5f": DEMO_COVERS.qilixiang,
  "photo-1470225620780-dba8ba36b745": DEMO_COVERS.qifengle,
  "photo-1459749411175-04bf5292ceea": DEMO_COVERS.daoxiang,
};

/** 存着旧地址的，换成现在这张；别的封面原样返回 */
export function currentCover(cover: string): string {
  if (!cover.startsWith("https://images.unsplash.com/")) return cover;
  const photo = cover.slice("https://images.unsplash.com/".length).split("?")[0];
  return OLD_PHOTOS[photo] ?? cover;
}
