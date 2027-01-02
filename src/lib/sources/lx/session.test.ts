import { describe, expect, it, vi } from "vitest";
import { Buffer } from "buffer";
import { constants, generateKeyPairSync, privateDecrypt, createDecipheriv } from "node:crypto";
import { loadLxUtils } from "./lxUtils";
import type { LxHttpRequest, LxHttpResponse } from "./protocol";
import { buildHttpRequest, startLxSession, type SendHttp } from "./session";

const INFO = {
  name: "测试",
  description: "",
  version: "1",
  author: "",
  homepage: "",
  rawScript: "",
};
const NO_HTTP: SendHttp = () => ({ response: Promise.reject(new Error("offline")), cancel() {} });

async function start(code: string, sendHttp: SendHttp = NO_HTTP) {
  const scope: Record<string, unknown> = {};
  const utils = await loadLxUtils();
  const alerts: string[] = [];
  const wrapped = `const globalThis = this; const lx = this.lx; ${code}`;
  const session = startLxSession(wrapped, INFO, sendHttp, utils, (t) => alerts.push(t), scope);
  return { session, alerts };
}

const reply = (body: string, statusCode = 200): LxHttpResponse => ({
  statusCode,
  statusMessage: "OK",
  headers: { "x-test": "1" },
  body: Buffer.from(body).toString("base64"),
});

describe("洛雪脚本运行现场", () => {
  it("等脚本联网之后才报到，再把取链请求交给它", async () => {
    const sendHttp: SendHttp = () => ({
      response: Promise.resolve(reply('{"base":"https://a.example"}')),
      cancel() {},
    });
    const { session } = await start(
      `const { EVENT_NAMES, on, send, request } = globalThis.lx;
       request("https://conf.example", { method: "GET" }, (err, resp, body) => {
         on(EVENT_NAMES.request, async ({ source, action, info }) =>
           [body.base, source, action, info.type, resp.statusCode, resp.bytes].join("|"));
         send(EVENT_NAMES.inited, { sources: { kw: { type: "music", actions: ["musicUrl"], qualitys: ["128k"] } } });
       });`,
      sendHttp
    );
    const info = await session.ready;
    expect(info.sources?.kw.qualitys).toEqual(["128k"]);
    const url = await session.callAction({
      source: "kw",
      action: "musicUrl",
      info: { type: "128k" },
    });
    expect(url).toBe("https://a.example|kw|musicUrl|128k|200|28");
  });

  it("脚本说自己没准备好、语法出错时都如实失败，并带出更新提醒", async () => {
    const refused = await start(
      `lx.send("updateAlert", { log: "请更新到 v9" }); lx.send("inited", { status: false, message: "卡密无效" });`
    );
    await expect(refused.session.ready).rejects.toThrow("卡密无效");
    expect(refused.alerts).toEqual(["请更新到 v9"]);
    const broken = await start("function( {");
    await expect(broken.session.ready).rejects.toThrow();
  });

  it("网络失败时回调拿到错误，取消后不再回调", async () => {
    const cancel = vi.fn();
    let resolve!: (value: LxHttpResponse) => void;
    const sent: LxHttpRequest[] = [];
    const sendHttp: SendHttp = (request) => {
      sent.push(request);
      return request.url.includes("slow")
        ? { response: new Promise((done) => (resolve = done)), cancel }
        : NO_HTTP(request);
    };
    const { session } = await start(
      `lx.on("request", () => new Promise((done) => {
         let called = false;
         lx.request("https://slow.example", {}, () => { called = true })();
         lx.request("https://bad.example", (err, resp, body) =>
           done([err.message, resp, body, called]));
       })); lx.send("inited", { sources: {} });`,
      sendHttp
    );
    await session.ready;
    const result = session.callAction({ source: "kw", action: "musicUrl", info: {} });
    resolve(reply("late"));
    expect(await result).toEqual(["offline", null, null, false]);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(sent).toHaveLength(2);
  });

  it("旧的 module.exports 脚本照样能用", async () => {
    const utils = await loadLxUtils();
    const code = `module.exports = { search: async (word) => [word] };`;
    const session = startLxSession(code, INFO, NO_HTTP, utils, undefined, {});
    expect((await session.ready).exportNames).toEqual(["search"]);
    expect(await session.callExport("search", ["晴天"])).toEqual(["晴天"]);
  });
});

describe("lx.request 的写法", () => {
  const decode = (body: string | null) => Buffer.from(body ?? "", "base64").toString();

  it("对象转 JSON，表单转成网址编码，文字原样发出", () => {
    const json = buildHttpRequest("https://a", { method: "post", body: { a: 1 }, timeout: 5000 });
    expect([json.method, decode(json.body), json.headers["Content-Type"], json.timeout]).toEqual([
      "POST",
      '{"a":1}',
      "application/json",
      5000,
    ]);
    const form = buildHttpRequest("https://a", { method: "POST", form: { q: "晴 天", n: 2 } });
    expect(decode(form.body)).toBe("q=%E6%99%B4+%E5%A4%A9&n=2");
    const own = buildHttpRequest("https://a", { headers: { "content-type": "text/x" }, body: "x" });
    expect(own.headers).toEqual({ "content-type": "text/x" });
  });
});

describe("lx.utils", () => {
  it("AES 按写明的模式加密，返回原始字节", async () => {
    const { crypto, buffer } = await loadLxUtils();
    const key = "1234567890123456";
    const iv = "6543210987654321";
    const cbc = crypto.aesEncrypt("hello", "aes-128-cbc", key, iv);
    expect(buffer.bufToString(cbc, "base64")).toBe("WcQYnUww0VTFgh1HE4gepg==");
    const ecb = crypto.aesEncrypt("hello", "aes-128-ecb", key, "");
    const decipher = createDecipheriv("aes-128-ecb", key, null);
    const plain = decipher.update(new Uint8Array(ecb), undefined, "utf8") + decipher.final("utf8");
    expect(plain).toBe("hello");
  });

  it("RSA 是不补位的公钥加密，对方能解开", async () => {
    const { crypto } = await loadLxUtils();
    const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 1024 });
    const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
    const encrypted = crypto.rsaEncrypt("canto", pem);
    expect(encrypted).toHaveLength(128);
    const plain = privateDecrypt(
      { key: privateKey, padding: constants.RSA_NO_PADDING },
      new Uint8Array(encrypted)
    );
    expect(plain.toString().replace(/\0/g, "")).toBe("canto");
  });

  it("摘要和编码转换与洛雪一致", async () => {
    const { crypto, buffer } = await loadLxUtils();
    expect(crypto.md5("hello")).toBe("5d41402abc4b2a76b9719d911017c592");
    expect(crypto.sha256("hello").slice(0, 8)).toBe("2cf24dba");
    expect(crypto.base64.decode(crypto.base64.encode("晴天"))).toBe("晴天");
    expect(buffer.bufToString(buffer.from("68656c6c6f", "hex"), "utf8")).toBe("hello");
    expect(crypto.randomBytes(8)).toHaveLength(8);
  });
});
