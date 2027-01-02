/**
 * 洛雪接口里的 lx.utils。脚本拿到的都是 Buffer，行为对齐洛雪桌面版：
 * aesEncrypt 按「aes-128-cbc」这类写法选算法、rsaEncrypt 是不补位的公钥加密。
 */
import { Buffer } from "buffer";
import type { CryptoJSApi, WordArray } from "crypto-js";

type Bytes = string | Uint8Array | ArrayBuffer | number[];

function toBuffer(data: unknown): Buffer {
  if (Buffer.isBuffer(data)) return data;
  if (data == null) return Buffer.alloc(0);
  if (typeof data === "string") return Buffer.from(data, "utf8");
  if (data instanceof ArrayBuffer) return Buffer.from(data);
  return Buffer.from(data as Uint8Array);
}

const toWords = (CryptoJS: CryptoJSApi, data: unknown): WordArray =>
  CryptoJS.enc.Hex.parse(toBuffer(data).toString("hex"));

function aesEncrypt(
  CryptoJS: CryptoJSApi,
  data: Bytes,
  mode: string,
  key: Bytes,
  iv?: Bytes
): Buffer {
  const name = String(mode).toLowerCase();
  const ecb = name.includes("ecb");
  if (!ecb && !name.includes("cbc")) throw new Error(`Unsupported cipher: ${mode}`);
  const encrypted = CryptoJS.AES.encrypt(toWords(CryptoJS, data), toWords(CryptoJS, key), {
    mode: ecb ? CryptoJS.mode.ECB : CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
    ...(ecb ? {} : { iv: toWords(CryptoJS, iv) }),
  });
  return Buffer.from(encrypted.ciphertext.toString(CryptoJS.enc.Hex), "hex");
}

interface DerNode {
  tag: number;
  body: Uint8Array;
  next: number;
}

function readDer(bytes: Uint8Array, offset: number): DerNode {
  let length = bytes[offset + 1];
  let start = offset + 2;
  if (length & 0x80) {
    const count = length & 0x7f;
    length = 0;
    for (let i = 0; i < count; i += 1) length = length * 256 + bytes[start + i];
    start += count;
  }
  return { tag: bytes[offset], body: bytes.subarray(start, start + length), next: start + length };
}

const toBigInt = (bytes: Uint8Array): bigint =>
  BigInt(`0x${Buffer.from(bytes).toString("hex") || "0"}`);

/** 从 PEM 公钥里取出模数和指数，SPKI 与 PKCS#1 两种写法都认。 */
function parsePublicKey(pem: string): { n: bigint; e: bigint; size: number } {
  const der = Buffer.from(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, ""), "base64");
  let sequence = readDer(der, 0).body;
  let first = readDer(sequence, 0);
  if (first.tag === 0x30) {
    const bits = readDer(sequence, first.next).body.subarray(1);
    sequence = readDer(bits, 0).body;
    first = readDer(sequence, 0);
  }
  const n = toBigInt(first.body);
  const e = toBigInt(readDer(sequence, first.next).body);
  const size = Math.ceil(n.toString(16).length / 2);
  return { n, e, size };
}

function rsaEncrypt(data: Bytes, key: string): Buffer {
  const { n, e, size } = parsePublicKey(key);
  let base = toBigInt(toBuffer(data)) % n;
  let exponent = e;
  let result = BigInt(1);
  const zero = BigInt(0);
  const one = BigInt(1);
  while (exponent > zero) {
    if (exponent & one) result = (result * base) % n;
    base = (base * base) % n;
    exponent >>= one;
  }
  return Buffer.from(result.toString(16).padStart(size * 2, "0"), "hex");
}

async function pump(data: Bytes, stream: GenericTransformStream): Promise<Buffer> {
  const source = new Response(new Uint8Array(toBuffer(data))).body!;
  const output = source.pipeThrough(stream as ReadableWritablePair<Uint8Array, Uint8Array>);
  return Buffer.from(await new Response(output).arrayBuffer());
}

export const createLxUtils = (CryptoJS: CryptoJSApi) => ({
  buffer: {
    from: (data: unknown, encoding?: BufferEncoding): Buffer =>
      typeof data === "string" ? Buffer.from(data, encoding) : toBuffer(data),
    bufToString: (data: unknown, format?: BufferEncoding): string =>
      (typeof data === "string" ? Buffer.from(data, "binary") : toBuffer(data)).toString(format),
  },
  crypto: {
    aesEncrypt: (data: Bytes, mode: string, key: Bytes, iv?: Bytes): Buffer =>
      aesEncrypt(CryptoJS, data, mode, key, iv),
    rsaEncrypt,
    randomBytes: (size: number): Buffer =>
      Buffer.from(globalThis.crypto.getRandomValues(new Uint8Array(size))),
    md5: (data: Bytes): string => CryptoJS.MD5(toWords(CryptoJS, data)).toString(),
    // 以下两个不在洛雪规范里，是本应用早期多给脚本的，保留给旧脚本用
    sha256: (data: Bytes): string => CryptoJS.SHA256(toWords(CryptoJS, data)).toString(),
    base64: {
      encode: (text: string): string => Buffer.from(text, "utf8").toString("base64"),
      decode: (text: string): string => Buffer.from(text, "base64").toString("utf8"),
    },
  },
  zlib: {
    inflate: (data: Bytes): Promise<Buffer> => pump(data, new DecompressionStream("deflate")),
    deflate: (data: Bytes): Promise<Buffer> => pump(data, new CompressionStream("deflate")),
  },
});

export type LxUtils = ReturnType<typeof createLxUtils>;

/** crypto-js 只在真的要跑脚本时才加载 */
export async function loadLxUtils(): Promise<LxUtils> {
  const loaded = await import("crypto-js");
  return createLxUtils(loaded.default ?? (loaded as unknown as CryptoJSApi));
}
