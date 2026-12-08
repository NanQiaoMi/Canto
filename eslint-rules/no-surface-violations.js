/* eslint-env node */
/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

/**
 * Enforce Canto visual restraint rules in src/components TSX files (docs/nbl/DESIGN.md):
 * - No arbitrary shadow-[...] classes (use shadow-float / shadow-raise / shadow-none)
 * - No tiny text-[8..10.5px] classes (use text-caption 12px+)
 * - No saturated purple/pink/cyan/indigo/violet/fuchsia color classes outside visualization
 * - No raw backdrop-blur outside src/components/ui/base/Surface.tsx
 *
 * Legacy offending files are grandfathered in eslint-rules/surface-allowlist.json and
 * removed batch-by-batch during Stage 5. Splash and test files are permanently excluded.
 */

const fs = require("node:fs");
const path = require("node:path");

const ALLOWLIST_PATH = path.join(__dirname, "surface-allowlist.json");
const BASE_FLOAT_FILES = new Set([
  "src/components/ui/base/Surface.tsx",
  "src/components/ui/base/Toast.tsx",
]);
let cachedBaselineAllowlist = null;

function getBaselineAllowlist() {
  if (cachedBaselineAllowlist !== null) return cachedBaselineAllowlist;
  try {
    const raw = JSON.parse(fs.readFileSync(ALLOWLIST_PATH, "utf8"));
    cachedBaselineAllowlist = new Set(Array.isArray(raw) ? raw : []);
  } catch {
    cachedBaselineAllowlist = new Set();
  }
  return cachedBaselineAllowlist;
}

const SURFACE_CHECKS = [
  {
    id: "arbitraryShadow",
    pattern: /shadow-\[/,
  },
  {
    id: "tinyText",
    pattern: /\btext-\[(?:8|9|10)(?:\.\d+)?px\]/,
  },
  {
    id: "saturatedColor",
    pattern:
      /\b(?:text|bg|border|from|via|to|ring|shadow|fill|stroke|outline|decoration|divide|caret|accent)-(?:purple|pink|cyan|indigo|violet|fuchsia)-\d{2,3}\b/,
    skipIf: (ctx) => ctx.isVisualization,
  },
  {
    id: "backdropBlur",
    pattern: /\bbackdrop-blur(?:-(?!float\b|glass\b)[^\s"'`]+)?(?![-\w])/,
    skipIf: (ctx) => ctx.isBaseFloatPrimitive,
  },
];

function normalizeComponentPath(filename) {
  if (!filename || filename === "<input>" || filename === "<text>") return "";
  const posix = String(filename).replace(/\\/g, "/");
  const marker = "src/components/";
  const idx = posix.lastIndexOf(marker);
  return idx >= 0 ? posix.slice(idx) : posix;
}

function isSkippedNonProductionLiteral(node) {
  const parent = node.parent;
  if (!parent) return false;
  if (
    parent.type === "ImportDeclaration" ||
    parent.type === "ExportNamedDeclaration" ||
    parent.type === "ExportAllDeclaration" ||
    parent.type === "TSLiteralType" ||
    parent.type === "ImportExpression"
  ) {
    return true;
  }
  if (
    parent.type === "CallExpression" &&
    parent.callee &&
    parent.callee.type === "Identifier" &&
    parent.callee.name === "require"
  ) {
    return true;
  }
  return false;
}

module.exports = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow arbitrary shadows, tiny text, saturated colors, and raw backdrop-blur outside allowlisted legacy components",
      recommended: false,
    },
    schema: [
      {
        type: "object",
        properties: {
          allowlist: {
            type: "array",
            items: { type: "string" },
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      arbitraryShadow:
        "禁止手写任意阴影 '{{match}}'，请改用 shadow-float、shadow-raise 或 shadow-none（docs/nbl/DESIGN.md §4）。",
      tinyText:
        "禁止使用小于 11px 的超小字号 '{{match}}'，请改用 text-caption（12px）及以上字阶（docs/nbl/DESIGN.md §3）。",
      saturatedColor:
        "禁止在非可视化组件中使用高饱和色类 '{{match}}'，界面仅用中性白强调与语义状态色（docs/nbl/DESIGN.md §2）。",
      backdropBlur:
        "禁止在基础浮层组件外直接使用 '{{match}}'，请改用 Surface level=\"float\"（docs/nbl/DESIGN.md §1、§5）。",
    },
  },

  create(context) {
    const rawFilename = context.getFilename ? context.getFilename() : context.filename || "";
    const relPath = normalizeComponentPath(rawFilename);
    if (!relPath.startsWith("src/components/") || !relPath.endsWith(".tsx")) {
      return {};
    }
    if (/\.(?:test|spec)\.tsx$/.test(relPath) || /(?:^|\/)__tests__\//.test(relPath)) {
      return {};
    }
    if (relPath.startsWith("src/components/layout/splash/")) {
      return {};
    }

    const optAllowlist =
      context.options && context.options[0] && Array.isArray(context.options[0].allowlist)
        ? new Set(context.options[0].allowlist)
        : getBaselineAllowlist();
    if (optAllowlist.has(relPath)) {
      return {};
    }

    const fileCtx = {
      isVisualization: relPath.startsWith("src/components/visualization/"),
      isBaseFloatPrimitive: BASE_FLOAT_FILES.has(relPath),
    };

    function checkText(node, text) {
      if (!text) return;
      for (const check of SURFACE_CHECKS) {
        if (check.skipIf && check.skipIf(fileCtx)) continue;
        const m = check.pattern.exec(text);
        if (m) {
          context.report({
            node,
            messageId: check.id,
            data: { match: m[0] },
          });
        }
      }
    }

    return {
      Literal(node) {
        if (typeof node.value !== "string") return;
        if (isSkippedNonProductionLiteral(node)) return;
        checkText(node, node.value);
      },
      TemplateElement(node) {
        if (node.parent && node.parent.parent && node.parent.parent.type === "TSLiteralType") {
          return;
        }
        const text = node.value && (node.value.cooked != null ? node.value.cooked : node.value.raw);
        checkText(node, text);
      },
    };
  },
};
