import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./screenChange.css";
import "./touch.css";
import { GlobalClientComponents } from "@/components/layout/GlobalClientComponents";
import { ThemeBootScript } from "@/components/layout/ThemeBootScript";
import { CantoSplashBootScript } from "@/components/layout/splash/splashBoot";
import { PanelErrorBoundary } from "@/components/shared/PanelErrorBoundary";

export const metadata: Metadata = {
  title: "Canto",
  description: "沉浸式音乐播放器",
  // 能装成单独的窗口（public/manifest.webmanifest），只是外壳，没有离线功能
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/logo.svg",
    apple: "/icons/canto-touch-180.png",
  },
};

/** 窗口标题栏的颜色，先按白天给；夜间由 useThemeVars 换 */
export const viewport: Viewport = { themeColor: "#F5F1E8" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // S6-7: 服务端默认白天，首帧前由 ThemeBootScript 按持久化的 themeMode
    // 切到夜间/跟随系统，避免刷新时颜色闪一下。
    <html lang="zh-CN" className="light" suppressHydrationWarning>
      <head>
        <ThemeBootScript />
        <CantoSplashBootScript />
      </head>
      <body className="w-screen h-screen overflow-hidden" suppressHydrationWarning>
        {/* 最后一道防线：任何未被面板级边界捕获的渲染错误都不再把整树卸载成白屏，
            而是降级成可重试的提示。GlobalClientComponents 留在边界外，
            这样媒体会话 / 音频看门狗等全局服务在主界面出错时仍继续运行。 */}
        <PanelErrorBoundary panelName="应用主界面" wholePage>
          {children}
        </PanelErrorBoundary>
        <GlobalClientComponents />
      </body>
    </html>
  );
}
