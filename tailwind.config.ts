import type { Config } from "tailwindcss";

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
        sans: [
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
          "-apple-system",
          "BlinkMacSystemFont",
          "SF Pro Display",
          "SF Pro Text",
          "serif",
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
        // ── 暗色液态玻璃 + 工艺质感 token（docs/nbl/DESIGN.md）──────────────
        // 三层表面：底层实色深邃；内容层半透明暗玻璃带内高光；浮层高透液态玻璃。
        surface: {
          base: "#0b0b0c",
          content: "rgb(24 24 28 / 0.72)",
          float: "rgb(18 19 24 / 0.74)",
        },
        // 文字只用三档不透明度：100 / 70 / 45。
        fg: {
          DEFAULT: "rgb(255 255 255)",
          secondary: "rgb(255 255 255 / 0.7)",
          tertiary: "rgb(255 255 255 / 0.45)",
        },
        // 主强调色：中性白，配合专辑动态取色与克制语义色建立层次。
        emphasis: {
          DEFAULT: "rgb(255 255 255)",
          contrast: "#0b0b0c",
        },
        line: {
          DEFAULT: "rgb(255 255 255 / 0.09)",
          strong: "rgb(255 255 255 / 0.16)",
        },
        // 语义状态色
        danger: "#f87171",
        warning: "#fbbf24",
        success: "#34d399",
        info: "#60a5fa",
      },
      boxShadow: {
        float: "0 20px 60px rgb(0 0 0 / 0.62), inset 0 1px 0 rgb(255 255 255 / 0.12)",
        raise: "0 8px 24px rgb(0 0 0 / 0.38), inset 0 1px 0 rgb(255 255 255 / 0.07)",
        stage: "0 28px 80px rgb(0 0 0 / 0.78), inset 0 1px 0 rgb(255 255 255 / 0.10)",
        glow: "0 0 24px rgb(255 255 255 / 0.22)",
      },
      fontSize: {
        caption: ["12px", { lineHeight: "16px" }],
        body: ["13px", { lineHeight: "20px" }],
        subhead: ["15px", { lineHeight: "22px" }],
        title: ["20px", { lineHeight: "28px" }],
        display: ["28px", { lineHeight: "34px" }],
      },
      borderRadius: {
        control: "6px",
        card: "12px",
        float: "20px",
      },
      backdropBlur: {
        glass: "20px",
        float: "36px",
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
