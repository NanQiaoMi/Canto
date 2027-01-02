import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { RuleTester } from "eslint";
import rule from "./no-surface-violations.js";

RuleTester.describe = describe;
RuleTester.it = it;

const ruleTester = new RuleTester({
  parserOptions: {
    ecmaVersion: 2022,
    sourceType: "module",
    ecmaFeatures: { jsx: true },
  },
});

const NO_ALLOWLIST = [{ allowlist: [] }];
const NEW_PANEL = "src/components/player/NewPanel.tsx";

ruleTester.run("no-surface-violations", rule, {
  valid: [
    // Paper-and-ink tokens
    {
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: `export const Card = () => <div className="bg-sheet text-ink border-line shadow-float rounded-card rounded-full text-body">ok</div>;`,
    },
    {
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: `export const Text = () => <span className="text-caption text-[11px] text-danger text-soft bg-field text-field-on">11px+</span>;`,
    },
    // Scrims behind small dialogs work by day and by night
    {
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: `export const Scrim = () => <div className="fixed inset-0 bg-black/50" />;`,
    },
    // Exported posters are pictures and may use gradients
    {
      filename: "src/components/social/PosterTemplates.tsx",
      options: NO_ALLOWLIST,
      code: `export const P = () => <div style={{ background: "linear-gradient(#000, #fff)" }} />;`,
    },
    // Drawn on black: only the text size is checked
    ...[
      "src/components/visualization/effects/Demo.tsx",
      "src/components/features-v7/RecordingPanel.tsx",
      "src/components/features-v7/DesktopLyrics.tsx",
    ].map((filename) => ({
      filename,
      options: NO_ALLOWLIST,
      code: `export const Demo = () => <div className="bg-black text-white text-purple-400 rounded-xl shadow-lg backdrop-blur-md bg-gradient-to-t" />;`,
    })),
    // Splash is excluded from app surface rules
    {
      filename: "src/components/layout/splash/CantoSplashScreen.tsx",
      options: NO_ALLOWLIST,
      code: `export const Splash = () => <div className="shadow-[0_1px_2px_#000] text-[9px] text-purple-400 backdrop-blur-xl" />;`,
    },
    // Test files are skipped
    {
      filename: "src/components/player/NewPanel.test.tsx",
      options: NO_ALLOWLIST,
      code: `export const Test = () => <div className="shadow-[0_1px_2px_#000] text-[9px]" />;`,
    },
    // Allowlisted legacy file (both POSIX and Windows separator normalization)
    {
      filename: "src/components/legacy/OldPanel.tsx",
      options: [{ allowlist: ["src/components/legacy/OldPanel.tsx"] }],
      code: `export const Old = () => <div className="shadow-[0_1px_2px_#000] text-[9px] text-purple-400 backdrop-blur-xl" />;`,
    },
    {
      filename: "D:\\repo\\src\\components\\legacy\\OldPanel.tsx",
      options: [{ allowlist: ["src/components/legacy/OldPanel.tsx"] }],
      code: `export const OldWin = () => <div className="shadow-[0_1px_2px_#000] text-[9px]" />;`,
    },
    // Import statements are ignored
    {
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: `import x from "./shadow-[test]/file"; export const X = x;`,
    },
  ],
  invalid: [
    ...[
      ["shadow-[0_12px_40px_rgba(0,0,0,0.6)]", "rawShadow"],
      ["hover:shadow-lg", "rawShadow"],
      ["drop-shadow-2xl", "rawShadow"],
      ["text-[9px]", "tinyText"],
      ["text-[10.5px]", "tinyText"],
      ["text-purple-400", "saturatedColor"],
      ["bg-cyan-500/20 border-fuchsia-400", "saturatedColor"],
      ["text-white", "fixedTone"],
      ["bg-white/10", "fixedTone"],
      ["border-white/[0.08]", "fixedTone"],
      ["bg-black", "fixedTone"],
      ["bg-black/90", "fixedTone"],
      ["text-neutral-400", "fixedTone"],
      ["bg-gradient-to-r", "gradient"],
      ["bg-[radial-gradient(circle,red,blue)]", "gradient"],
      ["rounded", "roundedCorner"],
      ["rounded-xl", "roundedCorner"],
      ["rounded-t-2xl", "roundedCorner"],
      ["rounded-[14px]", "roundedCorner"],
      ["backdrop-blur", "backdropBlur"],
      ["backdrop-blur-xl", "backdropBlur"],
    ].map(([cls, messageId]) => ({
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: `export const A = () => <div className="${cls}" />;`,
      errors: [{ messageId }],
    })),
    // Base components get no exemption
    {
      filename: "src/components/ui/base/Surface.tsx",
      options: NO_ALLOWLIST,
      code: `export const S = () => <div className="backdrop-blur-float" />;`,
      errors: [{ messageId: "backdropBlur" }],
    },
    // Text size still counts on the black stage
    {
      filename: "src/components/visualization/effects/Demo.tsx",
      options: NO_ALLOWLIST,
      code: `export const D = () => <div className="text-white text-[9px]" />;`,
      errors: [{ messageId: "tinyText" }],
    },
    {
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: "export const T = ({ ok }) => <div className={`text-[10px] ${ok ? 'bg-surface-base' : ''}`} />;",
      errors: [{ messageId: "tinyText" }],
    },
  ],
});

/** 从 src/app 出发，沿 import / import() / export from 能走到的全部源文件 */
function reachableFromApp(root) {
  const exists = (p) => fs.existsSync(p) && fs.statSync(p).isFile();
  const resolve = (from, spec) => {
    const base = spec.startsWith("@/")
      ? path.join(root, "src", spec.slice(2))
      : spec.startsWith(".")
        ? path.resolve(path.dirname(from), spec)
        : null;
    if (!base) return null;
    return [
      base,
      `${base}.tsx`,
      `${base}.ts`,
      path.join(base, "index.ts"),
      path.join(base, "index.tsx"),
    ].find(exists);
  };
  const queue = fs
    .readdirSync(path.join(root, "src", "app"), { recursive: true })
    .map((rel) => path.join(root, "src", "app", String(rel)))
    .filter((p) => /\.tsx?$/.test(p) && !/\.(?:test|spec)\./.test(p));
  const seen = new Set(queue);
  while (queue.length) {
    const file = queue.pop();
    const text = fs.readFileSync(file, "utf8");
    for (const m of text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g)) {
      const next = resolve(file, m[1]);
      if (next && /\.tsx?$/.test(next) && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return new Set([...seen].map((p) => path.relative(root, p).split(path.sep).join("/")));
}

describe("eslint-rules/surface-allowlist.json integrity", () => {
  const root = process.cwd();
  const allowlistPath = path.join(root, "eslint-rules", "surface-allowlist.json");
  const allowlist = JSON.parse(fs.readFileSync(allowlistPath, "utf8"));

  it("is a sorted, unique array of existing non-test component TSX paths", () => {
    expect(Array.isArray(allowlist)).toBe(true);
    expect(allowlist.length).toBeGreaterThan(0);

    const sorted = [...allowlist].sort();
    expect(allowlist).toEqual(sorted);
    expect(new Set(allowlist).size).toBe(allowlist.length);

    for (const rel of allowlist) {
      expect(rel).toMatch(/^src\/components\/.+\.tsx$/);
      expect(rel).not.toMatch(/\.(?:test|spec)\.tsx$/);
      expect(rel).not.toContain("__tests__/");
      expect(rel.startsWith("src/components/ui/base/")).toBe(false);
      expect(rel.startsWith("src/components/layout/splash/")).toBe(false);
      expect(fs.existsSync(path.join(root, rel))).toBe(true);
    }
  });

  it("lists only retired components that the app no longer mounts", () => {
    const reachable = reachableFromApp(root);
    // 先确认扫描真的走到了界面里，免得空集合让下面的断言白过
    expect(reachable.has("src/components/paper/SideSheet.tsx")).toBe(true);
    expect(reachable.has("src/components/visualization/VisualizationView.tsx")).toBe(true);
    expect(allowlist.filter((rel) => reachable.has(rel))).toEqual([]);
  });
});
