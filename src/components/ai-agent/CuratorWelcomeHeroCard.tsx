"use client";

import React, { useMemo, useState } from "react";
import { sheetStyles, formatArtist } from "@/components/paper/SideSheet";
import { usePlayerStore } from "@/store/playerStore";
import { getGreeting, getPromptGroups } from "./prompts";

interface CuratorWelcomeHeroCardProps {
  onSendPrompt: (text: string) => void;
}

/** 还没开始聊时的第一屏：正在放的歌、几句可以直接问的话、它能做什么 */
export const CuratorWelcomeHeroCard: React.FC<CuratorWelcomeHeroCardProps> = React.memo(
  ({ onSendPrompt }) => {
    const currentSong = usePlayerStore((state) => state.currentSong);
    const [hour] = useState(() => new Date().getHours());
    const groups = useMemo(() => getPromptGroups(hour, currentSong), [hour, currentSong]);

    return (
      <div className="shrink-0">
        <p className={sheetStyles.big}>{getGreeting(hour)}</p>
        <p className="mb-5 mt-2 text-soft">
          说歌名、一句歌词或想要的感觉，它去曲库和网上找。也可以让它播放、调音量、设睡眠定时、下载。
        </p>

        {currentSong && (
          <div className={sheetStyles.now}>
            <div className={sheetStyles.text}>
              <b className={sheetStyles.big}>{currentSong.title}</b>
              <span>{formatArtist(currentSong.artist)}</span>
            </div>
            <button
              type="button"
              className={sheetStyles.solid}
              onClick={() =>
                onSendPrompt(
                  `请帮我深度剖析当前播放的《${currentSong.title}》（${currentSong.artist}），解析它的编曲亮点与歌词意境。`
                )
              }
            >
              讲讲这首歌
            </button>
          </div>
        )}

        {groups.map((group) => (
          <section key={group.name}>
            <h3 className={sheetStyles.group}>{group.name}</h3>
            {group.prompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onSendPrompt(prompt)}
                className="block w-full border-t border-line py-3 text-left text-subhead transition-colors hover:text-spot"
              >
                {prompt}
              </button>
            ))}
          </section>
        ))}
      </div>
    );
  }
);

CuratorWelcomeHeroCard.displayName = "CuratorWelcomeHeroCard";
