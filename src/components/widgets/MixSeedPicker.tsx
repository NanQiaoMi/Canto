"use client";

import React, { useRef, useState } from "react";
import { SongRow, Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { getSongSourceLabel } from "@/lib/recommendation/onlineSupplement";
import { mergeCandidates } from "@/lib/recommendation/candidates";
import { multiSourceResolver } from "@/services/MultiSourceResolver";
import type { Song } from "@/types/song";

const MAX_RESULTS = 12;

interface MixSeedPickerProps {
  seed: Song | null;
  library: Song[];
  onPick: (song: Song) => void;
}

const sourceOf = (song: Song) => getSongSourceLabel(song) ?? "曲库";

/** 从哪首开始：先在曲库里找，再搜各平台 */
export function MixSeedPicker({ seed, library, onPick }: MixSeedPickerProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Song[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const job = useRef<AbortController | null>(null);

  const search = async () => {
    const words = query.trim();
    if (!words) return;
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    const lower = words.toLowerCase();
    const own = library.filter((song) =>
      `${song.title} ${song.artist}`.toLowerCase().includes(lower)
    );
    const show = (online: Song[]) =>
      setResults(
        mergeCandidates([
          [...own, ...online].map((song) => ({ song, kind: "library", reason: "" })),
        ])
          .slice(0, MAX_RESULTS)
          .map(({ song }) => song)
      );
    show([]);
    setIsSearching(true);
    const found = await multiSourceResolver
      .searchOnlineMusicSegmented(words, { signal: controller.signal })
      .catch(() => null);
    if (controller.signal.aborted) return;
    show(found?.all ?? []);
    setIsSearching(false);
  };

  return (
    <div>
      {seed ? (
        <SongRow
          song={seed}
          title={seed.title}
          cover={seed.cover}
          note={`${formatArtist(seed.artist)}，${sourceOf(seed)}`}
          meta="从这首开始"
        />
      ) : (
        <p className="py-3 text-soft">先搜一首歌当开头，曲库和各平台的歌都行。</p>
      )}
      <form
        className="mt-3 flex items-end gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}
      >
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="搜第一首歌"
          placeholder={seed ? "换一首，搜歌名或歌手" : "搜歌名或歌手"}
          className={sheetStyles.field}
        />
        <Word type="submit" disabled={!query.trim()}>
          搜
        </Word>
      </form>
      {results && (
        <div className="mt-2 max-h-72 overflow-y-auto" aria-label="搜到的歌">
          {results.map((song) => (
            <SongRow
              key={song.id}
              title={song.title}
              cover={song.cover}
              note={`${formatArtist(song.artist)}，${sourceOf(song)}`}
              onClick={() => {
                job.current?.abort();
                setIsSearching(false);
                setResults(null);
                setQuery("");
                onPick(song);
              }}
            />
          ))}
          {(isSearching || results.length === 0) && (
            <p role="status" className="py-3 text-soft">
              {isSearching ? "正在搜各平台" : "没有搜到，换个词试试"}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
