/* eslint-env node */
/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

/**
 * Enforce the paper-and-ink design rules in src/components TSX files (docs/nbl/DESIGN.md §8):
 * - No hard-coded white / black / gray classes (they ignore day and night; use ink / soft / sheet…)
 * - No backdrop-blur, no gradients, no hand-written or Tailwind default shadows
 * - No rounded corners other than rounded-full (discs, dots, the play button)
 * - No saturated purple / pink / cyan… classes
 * - No text smaller than 11px
 *
 * STAGE_FILES are the only places drawn on black (visualizer, desktop lyrics): only the text-size
 * rule applies there. PosterTemplates draws exported pictures, so gradients are allowed.
 * surface-allowlist.json lists retired components that nothing mounts any more; the rule's test
 * fails if one of them becomes reachable from src/app again.
 */

const fs = require("node:fs");
const path = require("node:path");

const ALLOWLIST_PATH = path.join(__dirname, "surface-allowlist.json");
const STAGE_FILES = new Set([
  "src/components/features-v7/DesktopLyrics.tsx",
  "src/components/features-v7/RecordingPanel.tsx",
]);
const POSTER_FILES = new Set(["src/components/social/PosterTemplates.tsx"]);
const onStage = (ctx) => ctx.isStage;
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
    id: "rawShadow",
    pattern: /(?<![-\w])(?:drop-)?shadow-(?:\[|(?:sm|md|lg|xl|2xl)\b)/,
    skipIf: onStage,
  },
  {
    id: "tinyText",
    pattern: /\btext-\[(?:8|9|10)(?:\.\d+)?px\]/,
  },
  {
    id: "saturatedColor",
    pattern:
      /\b(?:text|bg|border|from|via|to|ring|shadow|fill|stroke|outline|decoration|divide|caret|accent)-(?:purple|pink|cyan|indigo|violet|fuchsia)-\d{2,3}\b/,
    skipIf: onStage,
  },
  {
    // bg-black/20…/50 是小弹窗后面的遮罩，白天夜间都成立，放行
    id: "fixedTone",
    pattern:
      /\b(?:text|bg|border|from|via|to|ring|fill|stroke|outline|divide|placeholder|caret|accent)-(?:white|black(?!\/[2-5]\d\b)|(?:gray|zinc|neutral|slate|stone)-\d{2,3})\b/,
    skipIf: onStage,
  },
  {
    id: "gradient",
    pattern: /\bbg-gradient-to-|\b(?:linear|radial|conic)-gradient\(/,
    skipIf: (ctx) => ctx.isStage || ctx.isPoster,
  },
  {
    id: "roundedCorner",
    pattern: /\brounded(?:-(?:[trblse]{1,2}))?(?:-(?:sm|md|lg|xl|2xl|3xl)\b|-\[|(?![-\w]))/,
    skipIf: onStage,
  },
  {
    id: "backdropBlur",
    pattern: /\bbackdrop-blur(?:-[^\s"'`]+)?(?![-\w])/,
    skipIf: onStage,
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
        "Disallow fixed tones, blur, gradients, shadows, rounded corners and tiny text outside the paper-and-ink design",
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
      rawShadow:
        "不要用 '{{match}}'：平放的东西没有阴影，盖在上层的用 shadow-float（docs/nbl/DESIGN.md §4）。",
      tinyText:
        "'{{match}}' 太小看不清，请用 text-caption（12px）及以上（docs/nbl/DESIGN.md §3）。",
      saturatedColor:
        "不要用彩色类 '{{match}}'：界面只有墨色、封面专色和语义状态色（docs/nbl/DESIGN.md §2）。",
      fixedTone:
        "'{{match}}' 不会跟着白天 / 夜间变，请用 ink、soft、paper、sheet 或 fg / surface / line（docs/nbl/DESIGN.md §2）。",
      gradient: "不要用渐变 '{{match}}'，请用实色（docs/nbl/DESIGN.md §4）。",
      roundedCorner:
        "'{{match}}' 是圆角：这里一律直角，圆只留给唱片、圆点和播放键的 rounded-full（docs/nbl/DESIGN.md §4）。",
      backdropBlur: "不要用 '{{match}}'：纸面不透明，也不做玻璃效果（docs/nbl/DESIGN.md §4）。",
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
      isStage: relPath.startsWith("src/components/visualization/") || STAGE_FILES.has(relPath),
      isPoster: POSTER_FILES.has(relPath),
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
