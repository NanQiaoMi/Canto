import { describe, expect, it } from "vitest";
import { brightnessForLumas } from "./useCoverBrightness";

describe("brightnessForLumas", () => {
  it("darkens bright covers and barely touches dark ones", () => {
    expect(255 * brightnessForLumas(Array(64).fill(255))).toBeLessThan(112);
    expect(brightnessForLumas(Array(64).fill(40))).toBeGreaterThan(1);
  });

  it("keeps a bright patch readable even when the rest of the cover is dark", () => {
    const patchy = [...Array(59).fill(30), ...Array(5).fill(230)];
    expect(230 * brightnessForLumas(patchy)).toBeLessThan(112);
  });
});
