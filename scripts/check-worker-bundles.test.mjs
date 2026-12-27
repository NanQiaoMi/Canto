/* eslint-env node */
import { afterEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SCRIPT = path.join(process.cwd(), "scripts", "check-worker-bundles.mjs");
const temps = [];

afterEach(() => temps.splice(0).forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

function run(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "worker-bundles-"));
  temps.push(dir);
  fs.mkdirSync(path.join(dir, "src"));
  for (const [rel, text] of Object.entries(files)) {
    const file = path.join(dir, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
  const args = [SCRIPT, "--src", path.join(dir, "src"), "--next", path.join(dir, ".next")];
  return spawnSync(process.execPath, args, { encoding: "utf8" });
}

const GOOD = `const w = new Worker(
  new URL("./a.worker.ts", import.meta.url), { type: "module" });`;

describe("check-worker-bundles", () => {
  it("accepts literal worker construction and a compiled build", () => {
    const result = run({
      "src/a.ts": GOOD,
      ".next/build-manifest.json": "{}",
      ".next/static/chunks/a.js": "",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("1 worker references");
  });

  it("rejects a worker URL that is passed around", () => {
    const result = run({
      "src/a.ts": `\ncreatePool(new URL("../a.worker.ts", import.meta.url), {});`,
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("a.ts:2");
  });

  it("rejects raw TypeScript in the build output", () => {
    const result = run({
      "src/a.ts": GOOD,
      ".next/build-manifest.json": "{}",
      ".next/static/media/a.worker.123.ts": "",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("uncompiled TypeScript");
  });
});
