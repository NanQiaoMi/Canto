"use client";

import "./globals.css";
import { CrashedPage } from "@/components/layout/CrashedPage";

/** 连根布局都坏了才会到这里，平时由 layout 里的 PanelErrorBoundary 接住 */
export default function GlobalError({ error }: { error: Error }) {
  return (
    <html lang="zh-CN" className="light">
      <head>
        <title>出错了，Canto</title>
      </head>
      <body>
        <CrashedPage message={error.message} hint="重新打开一般就好。歌和歌单都还在。" />
      </body>
    </html>
  );
}
