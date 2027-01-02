"use client";

import React from "react";
import { PaperLyrics } from "@/components/paper/PaperLyrics";
import { SongGroove } from "@/components/paper/SongGroove";
import { useBilingualLyricParser } from "@/hooks/useBilingualLyricParser";
import { useGroove } from "@/hooks/useGroove";
import type { LoopPicking } from "@/hooks/useLoopPicking";
import { useLoopPiece } from "@/hooks/useLoopPiece";
import { adjustLoop } from "@/store/actions/loopActions";
import type { Song } from "@/types/song";
import { LoopStrip } from "./LoopStrip";

interface PlayerLyricsProps {
  song: Song | null;
  fontSize: number;
  picking: LoopPicking;
}

/** 播放页右边：歌词，没有歌词就是一行一行的线。循环一段在这上面选，也印在这上面。 */
export function PlayerLyrics({ song, fontSize, picking }: PlayerLyricsProps) {
  const { lyrics, hasLyrics } = useBilingualLyricParser(
    song?.lyrics ?? "",
    song?.translationLyrics ?? "",
    song?.transliterationLyrics ?? ""
  );
  const lines = lyrics.merged;
  const groove = useGroove(song && !hasLyrics ? song.id : null);
  const loop = useLoopPiece(song?.id);
  const { isOn, from, mark, finish } = picking;
  const piece = isOn ? null : loop;
  const way = hasLyrics ? "lines" : groove && typeof groove !== "string" ? "groove" : "none";
  const footer =
    isOn || piece ? <LoopStrip picking={picking} way={way} piece={piece} /> : undefined;

  const pickLine = (index: number) => {
    const { time } = lines[index];
    if (from === null) return mark(time);
    // 最后一句唱到下一句开口为止；后面没有了就到歌放完
    const last = Math.max(from, time);
    const next = lines.find((line) => line.time > last);
    finish(Math.min(from, time), next?.time ?? Infinity);
  };

  return (
    <PaperLyrics
      song={song}
      fontSize={fontSize}
      footer={footer}
      piece={piece}
      picking={
        isOn
          ? {
              picked: new Set(from === null ? [] : [lines.findIndex((line) => line.time === from)]),
              onToggle: pickLine,
            }
          : undefined
      }
      noLyrics={
        song && (
          <SongGroove
            song={song}
            footer={footer}
            piece={piece}
            onAdjust={adjustLoop}
            picking={isOn ? { from, mark, finish } : undefined}
          />
        )
      }
    />
  );
}
