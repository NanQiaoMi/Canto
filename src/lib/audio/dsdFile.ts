import type { DSDRate } from "@/store/dsdProcessingStore";

/** 文件选择框接受的扩展名。 */
export const DSD_FILE_ACCEPT = ".dsf,.dff";

const HEADER_BYTES = 4096;
const BASE_RATE = 2822400;
const RATES: Array<[multiple: number, rate: DSDRate]> = [
  [1, "dsd64"],
  [2, "dsd128"],
  [4, "dsd256"],
  [8, "dsd512"],
];

function indexOfAscii(bytes: Uint8Array, text: string): number {
  for (let i = 0; i + text.length <= bytes.length; i++) {
    if ([...text].every((char, offset) => bytes[i + offset] === char.charCodeAt(0))) return i;
  }
  return -1;
}

export interface DSDHeader {
  rate: DSDRate;
  /** 文件头声明的大小；实际文件比它小，说明没下载完或已损坏。 */
  expectedBytes: number;
}

function readFields(bytes: Uint8Array): { sampleRate: number; expectedBytes: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // DSF（小端）：28 字节的 "DSD " 块、52 字节的 "fmt " 块（采样率在其第 28 字节），然后是 "data" 块。
  if (indexOfAscii(bytes.subarray(0, 4), "DSD ") === 0) {
    const isFormatChunk = indexOfAscii(bytes.subarray(28, 32), "fmt ") === 0;
    if (!isFormatChunk || bytes.length < 92) return null;
    return {
      sampleRate: view.getUint32(56, true),
      expectedBytes: 80 + Number(view.getBigUint64(84, true)),
    };
  }
  // DFF（大端）：每块都是 4 字节块名加 8 字节长度，采样率在 "FS  " 块里。
  if (indexOfAscii(bytes.subarray(0, 4), "FRM8") === 0) {
    const chunk = indexOfAscii(bytes, "FS  ");
    if (chunk < 0 || chunk + 16 > bytes.length) return null;
    return {
      sampleRate: view.getUint32(chunk + 12, false),
      expectedBytes: 12 + Number(view.getBigUint64(4, false)),
    };
  }
  return null;
}

/** 读取文件头；不是有效的 DSF / DFF 文件时返回 null。 */
export async function readDSDHeader(file: Blob): Promise<DSDHeader | null> {
  const bytes = new Uint8Array(await file.slice(0, HEADER_BYTES).arrayBuffer());
  const fields = readFields(bytes);
  if (!fields) return null;
  // 48 kHz 系（如 3.072 MHz）与 44.1 kHz 系归为同一档。
  const multiple = fields.sampleRate / BASE_RATE;
  const rate = RATES.find(([value]) => multiple >= value && multiple < value * 1.1)?.[1];
  return rate ? { rate, expectedBytes: fields.expectedBytes } : null;
}
