import { describe, expect, it } from "vitest";
import { audioKindOf } from "./audioKind";

const file = (...head: (string | number)[]) => {
  const bytes = head.flatMap((part) =>
    typeof part === "string" ? [...part].map((c) => c.charCodeAt(0)) : [part]
  );
  return new Uint8Array([...bytes, ...Array(16).fill(0)]).buffer;
};

describe("看文件开头认格式", () => {
  it.each([
    [file("fLaC"), "flac"],
    [file("ID3"), "mp3"],
    [file(0xff, 0xfb), "mp3"],
    [file(0xff, 0xf1), "aac"],
    [file(0, 0, 0, 0x20, "ftypM4A "), "m4a"],
    [file("OggS"), "ogg"],
    [file("<html>"), undefined],
    [new ArrayBuffer(3), undefined],
  ])("%#", (data, ext) => expect(audioKindOf(data)?.ext).toBe(ext));
});
