import { afterEach, describe, expect, it } from "vitest";
import { foldToEdge, markField } from "./screenMarks";

const read = (name: string) => document.documentElement.style.getPropertyValue(name);
const CLIP = "polygon(0px 0px, 50px 0px, 40px 100%, 0px 100%)";

describe("screenMarks", () => {
  afterEach(() => {
    document.body.replaceChildren();
    document.documentElement.removeAttribute("style");
  });

  it("色块并成左边那条线", () => {
    expect(foldToEdge(CLIP)).toBe("polygon(0px 0px, 0px 0px, 0px 100%, 0px 100%)");
  });

  it("去没有色块的页面时收成线，回来时从线展开", () => {
    const field = document.createElement("div");
    field.dataset.fly = "field";
    field.style.clipPath = CLIP;
    document.body.append(field);
    markField("from");
    field.remove();
    markField("to");
    expect(read("--field-to")).toBe(foldToEdge(read("--field-from")));

    markField("from");
    document.body.append(field);
    markField("to");
    expect(read("--field-from")).toBe(foldToEdge(read("--field-to")));
  });
});
