import React from "react";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { Word } from "@/components/paper/SideSheet";
import { openStorage } from "@/store/actions/storageActions";

/** 面板里要用到曲库，可曲库是空的：说清楚，再给一条直接去导入的路 */
export function EmptyLibrary({ hint }: { hint: string }) {
  return (
    <EmptyNote art="record" title="曲库里还没有歌" hint={hint}>
      <Word onClick={() => openStorage("import")}>去导入音乐</Word>
    </EmptyNote>
  );
}

/** 面板围着正在放的歌转，可现在没放歌 */
export function NothingPlaying({ hint }: { hint: string }) {
  return (
    <EmptyNote art="record" title="还没有放歌" hint={hint}>
      <Word onClick={() => openStorage("songs")}>去曲库挑一首</Word>
    </EmptyNote>
  );
}
