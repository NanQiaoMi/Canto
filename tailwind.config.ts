import type { Config } from "tailwindcss";

type ColorArgs = { opacityValue?: string };

/**
 * 颜色 token 的数值写在 globals.css：:root 是尚未换新的深色面板，.paper 是纸面。
 * 带默认透明度的 token（如次要文字）用 --a-*；写了 /60 这类修饰时以修饰为准。
 */
function token(name: string, hasDefaultAlpha = false): string {
  if (!hasDefaultAlpha) return `rgb(var(--c-${name}) / <alpha-value>)`;
  const color = ({ opacityValue }: ColorArgs) =>
    `rgb(var(--c-${name}) / ${
      !opacityValue || opacityValue.startsWith("var(") ? `var(--a-${name})` : opacityValue
    })`;
  // Tailwind 3 支持函数颜色，但类型声明只写了 string
  return color as unknown as string;
}

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/lyrics/**/*.ts",
  ],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        // 界面字体：西文 Outfit（随包，OFL 授权），中文用系统黑体
        sans: [
          "Outfit",
          "PingFang SC",
          "Noto Sans SC",
          "Source Han Sans SC",
          "Microsoft YaHei",
          "Segoe UI",
          "sans-serif",
        ],
        serif: [
          "FZXiaoBiaoSong-B05S",
          "FZXiaoBiaoSong-B05",
          "FZXBSJW",
          "Fangzheng Xiaobiaosong",
          "方正小标宋简体",
          "方正小标宋",
          "Songti SC",
          "Noto Serif SC",
          "Source Han Serif SC",
          "SimSun",
          "STSong",
          "serif",
        ],
        // 歌词字体选项：界面的 sans / serif 都是宋体，歌词要能真正选到黑体和手写体
        "lyric-sans": [
          "PingFang SC",
          "Noto Sans SC",
          "Source Han Sans SC",
          "Microsoft YaHei",
          "Segoe UI",
          "sans-serif",
        ],
        // 西文手写体在前（不含汉字），汉字落到系统自带的楷体（行楷加粗后小字会糊）
        "lyric-hand": ["Segoe Print", "Bradley Hand", "Kaiti SC", "KaiTi", "STKaiti", "cursive"],
      },
      colors: {
        // 旧调色板：仍被现有组件使用，阶段 5 换皮时逐步退场，不在新代码里使用。
        primary: "#a855f7",
        secondary: "#ec4899",
        accent: "#06b6d4",
        // ── 纸与墨（docs/nbl/DESIGN.md）：field / spot 随封面变化 ──────────────
        paper: token("paper"),
        sheet: token("sheet"),
        ink: token("ink"),
        soft: token("soft"),
        field: { DEFAULT: token("field"), on: token("on-field") },
        spot: { DEFAULT: token("spot"), on: token("on-spot") },
        // ── 语义 token：同一个类名在 .paper 里是纸面，在外面仍是旧的深色面板 ──
        surface: {
          base: token("surface-base"),
          content: token("surface-content", true),
          float: token("surface-float", true),
        },
        fg: {
          DEFAULT: token("fg"),
          secondary: token("fg-secondary", true),
          tertiary: token("fg-tertiary", true),
        },
        emphasis: {
          DEFAULT: token("emphasis"),
          contrast: token("emphasis-contrast"),
        },
        line: {
          DEFAULT: token("line", true),
          strong: token("line-strong", true),
        },
        // 语义状态色
        danger: token("danger"),
        warning: token("warning"),
        success: token("success"),
        info: token("info"),
      },
      boxShadow: {
        float: "var(--shadow-float)",
        raise: "var(--shadow-raise)",
        stage: "var(--shadow-stage)",
        glow: "var(--shadow-glow)",
      },
      fontSize: {
        caption: ["12px", { lineHeight: "16px" }],
        body: ["13px", { lineHeight: "20px" }],
        subhead: ["15px", { lineHeight: "22px" }],
        title: ["20px", { lineHeight: "28px" }],
        display: ["28px", { lineHeight: "34px" }],
      },
      borderRadius: {
        control: "var(--radius-control)",
        card: "var(--radius-card)",
        float: "var(--radius-float)",
      },
      backdropBlur: {
        glass: "var(--blur-glass)",
        float: "var(--blur-float)",
      },
      animation: {
        "gradient-flow": "gradient-flow 15s ease infinite",
        float: "float 6s ease-in-out infinite",
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "spin-slow": "spin 8s linear infinite",
      },
      keyframes: {
        "gradient-flow": {
          "0%, 100%": {
            "background-size": "200% 200%",
            "background-position": "left center",
          },
          "50%": {
            "background-size": "200% 200%",
            "background-position": "right center",
          },
        },
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-20px)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
