#!/usr/bin/env node
// Web Worker bundling gate. Bundlers only compile a worker for the literal expression
// `new Worker(new URL("./x.worker.ts", import.meta.url))`. If the URL is built elsewhere and
// passed around, the raw .ts file is copied to static/media and browsers refuse to run it,
// while unit tests (mocked Worker) stay green.
// 1. source: every worker URL must sit directly inside `new Worker(`.
// 2. build:  no TypeScript file may be emitted under <next>/static (skipped without a build).
// Usage: node scripts/check-worker-bundles.mjs [--src src] [--next .next]
/* eslint-env node */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const readArg = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const srcDir = readArg("--src", "src");
const nextDir = readArg("--next", ".next");

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });

const WORKER_URL =
  /new\s+URL\(\s*["'`][^"'`]*worker[^"'`]*\.[cm]?[jt]sx?["'`]\s*,\s*import\.meta\.url/g;
const errors = [];
let references = 0;

for (const file of walk(srcDir)) {
  if (!/\.[jt]sx?$/.test(file) || /\.(test|spec)\./.test(file)) continue;
  const text = fs.readFileSync(file, "utf8");
  for (const match of text.matchAll(WORKER_URL)) {
    const before = text.slice(0, match.index);
    const line = before.split("\n").length;
    // Skip doc comments that quote the pattern.
    if (/^\s*(\*|\/\/|\/\*)/.test(before.slice(before.lastIndexOf("\n") + 1))) continue;
    references += 1;
    if (!/new\s+Worker\(\s*$/.test(before)) {
      errors.push(
        `${file}:${line} worker URL is not wrapped in a literal new Worker(new URL(...))`
      );
    }
  }
}

const staticDir = path.join(nextDir, "static");
const hasBuild = fs.existsSync(path.join(nextDir, "build-manifest.json"));
if (hasBuild && fs.existsSync(staticDir)) {
  for (const file of walk(staticDir)) {
    if (/\.[cm]?tsx?$/.test(file)) errors.push(`${file} uncompiled TypeScript shipped to browsers`);
  }
}

for (const error of errors) console.error(`  FAIL ${error}`);
const scope = hasBuild ? `source + ${nextDir}` : "source only (no build output)";
console.log(
  `[worker-bundles] ${errors.length ? "FAIL" : "PASS"} - ${references} worker references, ${scope}`
);
process.exit(errors.length ? 1 : 0);
