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
    // Clean Canto design tokens
    {
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: `export const Card = () => <div className="bg-surface-content rounded-card shadow-raise text-body text-fg">ok</div>;`,
    },
    {
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: `export const Text = () => <span className="text-caption text-[11px] text-danger border-line">11px+</span>;`,
    },
    // Token-based backdrop-blur-float and backdrop-blur-glass are allowed in any component
    {
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: `export const GlassBtn = () => <button className="backdrop-blur-glass shadow-stage shadow-glow" />;`,
    },
    {
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: `export const FloatBar = () => <div className="backdrop-blur-float bg-surface-float shadow-float" />;`,
    },
    // Base float primitives (Surface, Toast) are allowed to declare backdrop-blur
    {
      filename: "src/components/ui/base/Surface.tsx",
      options: NO_ALLOWLIST,
      code: `export const Surface = () => <div className="bg-surface-float backdrop-blur-float shadow-float rounded-float" />;`,
    },
    {
      filename: "src/components/ui/base/Toast.tsx",
      options: NO_ALLOWLIST,
      code: `export const Toast = () => <div className="bg-surface-float backdrop-blur-float shadow-float rounded-float" />;`,
    },
    // Visualization components may use saturated colors
    {
      filename: "src/components/visualization/effects/Demo.tsx",
      options: NO_ALLOWLIST,
      code: `export const Demo = () => <div className="text-purple-400 bg-cyan-500/20" />;`,
    },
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
    {
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: `export const A = () => <div className="shadow-[0_12px_40px_rgba(0,0,0,0.6)]" />;`,
      errors: [{ messageId: "arbitraryShadow" }],
    },
    {
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: `export const B = () => <span className="text-[9px]" />;`,
      errors: [{ messageId: "tinyText" }],
    },
    {
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: `export const B2 = () => <span className="text-[10.5px]" />;`,
      errors: [{ messageId: "tinyText" }],
    },
    {
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: `export const C = () => <span className="text-purple-400" />;`,
      errors: [{ messageId: "saturatedColor" }],
    },
    {
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: `export const C2 = () => <span className="bg-cyan-500/20 border-fuchsia-400" />;`,
      errors: [{ messageId: "saturatedColor" }],
    },
    {
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: `export const D = () => <div className="backdrop-blur-xl" />;`,
      errors: [{ messageId: "backdropBlur" }],
    },
    {
      filename: "src/components/ui/base/Button.tsx",
      options: NO_ALLOWLIST,
      code: `export const Btn = () => <button className="backdrop-blur-xl" />;`,
      errors: [{ messageId: "backdropBlur" }],
    },
    {
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: "export const T = ({ ok }) => <div className={`text-[10px] ${ok ? 'bg-surface-base' : ''}`} />;",
      errors: [{ messageId: "tinyText" }],
    },
    {
      filename: NEW_PANEL,
      options: NO_ALLOWLIST,
      code: `export const Multi = () => <div className="backdrop-blur-[40px] shadow-[0_8px_20px_#000] text-[8.5px] text-indigo-400" />;`,
      errors: [
        { messageId: "arbitraryShadow" },
        { messageId: "tinyText" },
        { messageId: "saturatedColor" },
        { messageId: "backdropBlur" },
      ],
    },
  ],
});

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
});
