import { expect, it } from "vitest";
import { formatArtist } from "./artistName";

it("几位歌手之间一律写「、」，没写的说未知", () => {
  expect(formatArtist("甲;乙；丙")).toBe("甲、乙、丙");
  expect(formatArtist("甲; 乙;")).toBe("甲、乙");
  // 名字里本来就有的斜杠和 & 不动
  expect(formatArtist("AC/DC;A & B")).toBe("AC/DC、A & B");
  for (const empty of [undefined, "", ";"]) expect(formatArtist(empty)).toBe("未知歌手");
});
