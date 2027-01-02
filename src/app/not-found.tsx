import type { Metadata } from "next";
import { DeadEnd } from "@/components/layout/DeadEnd";
import styles from "@/components/layout/DeadEnd.module.css";

export const metadata: Metadata = { title: "没有这一页，Canto" };

export default function NotFound() {
  return (
    <DeadEnd title="没有这一页" hint="网址可能写错了。你的歌和歌单都还在。">
      {/* 整页重新打开：首页从头开始，不带着这一页的状态过去 */}
      <a href="/" className={styles.main}>
        回首页
      </a>
    </DeadEnd>
  );
}
