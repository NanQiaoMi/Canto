import { describe, expect, it } from "vitest";
import { readDSDHeader } from "./dsdFile";

function dsfHeader(sampleRate: number): Blob {
  const bytes = new Uint8Array(92);
  const text = new TextEncoder();
  bytes.set(text.encode("DSD "), 0);
  bytes.set(text.encode("fmt "), 28);
  const view = new DataView(bytes.buffer);
  view.setUint32(56, sampleRate, true);
  view.setBigUint64(84, BigInt(1012), true);
  return new Blob([bytes]);
}

function dffHeader(sampleRate: number): Blob {
  const bytes = new Uint8Array(80);
  const text = new TextEncoder();
  bytes.set(text.encode("FRM8"), 0);
  bytes.set(text.encode("FS  "), 48);
  const view = new DataView(bytes.buffer);
  view.setBigUint64(4, BigInt(2000), false);
  view.setUint32(56, 4, false);
  view.setUint32(60, sampleRate, false);
  return new Blob([bytes]);
}

describe("readDSDHeader", () => {
  it.each([
    [2822400, "dsd64"],
    [3072000, "dsd64"],
    [5644800, "dsd128"],
    [11289600, "dsd256"],
    [22579200, "dsd512"],
  ])("reads %i Hz from DSF and DFF headers as %s", async (sampleRate, rate) => {
    await expect(readDSDHeader(dsfHeader(sampleRate))).resolves.toEqual({
      rate,
      expectedBytes: 1092,
    });
    await expect(readDSDHeader(dffHeader(sampleRate))).resolves.toEqual({
      rate,
      expectedBytes: 2012,
    });
  });

  it("rejects files that only carry the extension", async () => {
    await expect(readDSDHeader(new Blob(["ID3 not dsd at all"]))).resolves.toBeNull();
    await expect(readDSDHeader(new Blob([]))).resolves.toBeNull();
    await expect(readDSDHeader(new Blob(["DSD "]))).resolves.toBeNull();
    await expect(readDSDHeader(dsfHeader(44100))).resolves.toBeNull();
  });
});
