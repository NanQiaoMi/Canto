#!/usr/bin/env node
// 设计债量化：统计 src/components 非测试 .tsx 里违反「纸与墨」规则的写法（docs/nbl/DESIGN.md §8）。
// 可视化页是黑底、旧组件已停用，单独列出，不计入目标。
// 用法：node scripts/design/audit-surface.mjs [--root <dir>] [--json <path>] [--top <n>]
// 只报告、不失败；拦截由 eslint-rules/no-surface-violations.js 负责。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const METRICS = [
  { key: "backdropBlur", label: "`backdrop-blur`", target: "0", pattern: /backdrop-blur/g },
  {
    key: "gradient",
    label: "渐变（`bg-gradient-to` / `linear-` / `radial-` / `conic-gradient`）",
    target: "0（海报除外）",
    pattern: /bg-gradient-to|(?:linear|radial|conic)-gradient/g,
  },
  {
    key: "fixedTone",
    label: "写死的黑白灰（`text-white` `bg-black` 等）",
    target: "0",
    pattern:
      /\b(?:text|bg|border|from|via|to|ring|fill|stroke|outline|divide|placeholder|caret|accent)-(?:white|black(?!\/[2-5]\d\b)|(?:gray|zinc|neutral|slate|stone)-\d{2,3})\b/g,
  },
  {
    key: "roundedCorner",
    label: "圆角（`rounded-full` 除外）",
    target: "0",
    pattern: /\brounded(?:-(?:[trblse]{1,2}))?(?:-(?:sm|md|lg|xl|2xl|3xl)\b|-\[)/g,
  },
  { key: "arbitraryShadow", label: "手写阴影 `shadow-[...]`", target: "0", pattern: /shadow-\[/g },
  {
    key: "tinyText",
    label: "超小字号 `text-[8–10.5px]`",
    target: "0",
    pattern: /text-\[(?:8|9|10)(?:\.\d+)?px\]/g,
  },
  {
    key: "saturatedColor",
    label: "紫 / 粉 / 青 / 靛等高饱和色类",
    target: "0",
    pattern:
      /\b(?:text|bg|border|from|via|to|ring|shadow|fill|stroke|outline|decoration|divide|caret|accent)-(?:purple|pink|cyan|indigo|violet|fuchsia)-\d{2,3}\b/g,
  },
  {
    key: "emoji",
    label: "UI 文案里的 emoji",
    target: "0",
    pattern: /\p{Extended_Pictographic}/gu,
    stripComments: true,
  },
  {
    key: "hypeWords",
    label: "「神经 / 量子 / 极致 / 高奢 / 次世代」等词",
    target: "0",
    pattern: /神经|量子|极致|高奢|次世代/g,
    stripComments: true,
  },
];

const STAGE =
  /^src\/components\/(?:visualization\/|features-v7\/(?:DesktopLyrics|RecordingPanel)\.tsx)/;

/** 在用的界面 / 可视化黑底 / 已停用的旧组件 */
export function groupOf(file, retired) {
  if (retired.has(file)) return "retired";
  return STAGE.test(file) ? "stage" : "live";
}

function readRetired(root) {
  const file = path.join(root, "eslint-rules", "surface-allowlist.json");
  return new Set(fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : []);
}

/** 去掉块注释与整行 // 注释（行内 // 不动，避免误伤 URL）。 */
export function stripComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !/^\s*\/\//.test(line))
    .join("\n");
}

export function auditSource(text) {
  const withoutComments = stripComments(text);
  const counts = {};
  for (const metric of METRICS) {
    const source = metric.stripComments ? withoutComments : text;
    counts[metric.key] = (source.match(metric.pattern) ?? []).length;
  }
  return counts;
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (p.endsWith(".tsx") && !/\.(test|spec)\.tsx$/.test(p)) out.push(p);
  }
  return out;
}

export function auditDir(root) {
  const componentsDir = path.join(root, "src", "components");
  const retired = readRetired(root);
  const zero = () => Object.fromEntries(METRICS.map((m) => [m.key, 0]));
  const totals = zero();
  const live = zero();
  const files = [];
  for (const file of walk(componentsDir).sort()) {
    const counts = auditSource(fs.readFileSync(file, "utf8"));
    const sum = Object.values(counts).reduce((a, b) => a + b, 0);
    const rel = path.relative(root, file).split(path.sep).join("/");
    const group = groupOf(rel, retired);
    for (const key of Object.keys(totals)) {
      totals[key] += counts[key];
      if (group === "live") live[key] += counts[key];
    }
    if (sum > 0) files.push({ file: rel, group, counts, sum });
  }
  files.sort((a, b) => b.sum - a.sum || a.file.localeCompare(b.file));
  return { scannedFiles: walk(componentsDir).length, totals, live, files };
}

export function formatMarkdown(report, top = 10) {
  const lines = [
    `## 设计债量化（src/components 非测试 .tsx，共 ${report.scannedFiles} 个文件）`,
    "",
    "| 指标 | 在用的界面 | 目标 | 含可视化和停用组件 |",
    "| --- | ---: | ---: | ---: |",
    ...METRICS.map(
      (m) => `| ${m.label} | ${report.live[m.key]} | ${m.target} | ${report.totals[m.key]} |`
    ),
  ];
  const live = report.files.filter((f) => f.group === "live");
  if (top > 0 && live.length > 0) {
    lines.push("", `### 问题最多的 ${Math.min(top, live.length)} 个文件`, "");
    lines.push("| 文件 | 合计 |", "| --- | ---: |");
    for (const f of live.slice(0, top)) lines.push(`| \`${f.file}\` | ${f.sum} |`);
  }
  return lines.join("\n");
}

function main(argv) {
  const arg = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const root = path.resolve(arg("--root") ?? process.cwd());
  const top = Number(arg("--top") ?? 10);
  const report = auditDir(root);
  const jsonOut = arg("--json");
  if (jsonOut) {
    fs.mkdirSync(path.dirname(path.resolve(jsonOut)), { recursive: true });
    fs.writeFileSync(path.resolve(jsonOut), JSON.stringify(report, null, 2) + "\n");
  }
  console.log(formatMarkdown(report, top));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
