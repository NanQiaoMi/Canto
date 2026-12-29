"use client";

import React, { useCallback, useMemo, useState } from "react";
import { AskFirst } from "@/components/paper/AskFirst";
import { SwitchRow, Word } from "@/components/paper/SideSheet";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { useGradualCount } from "@/hooks/useGradualCount";
import { generateHealthReport, type HealthIssue } from "@/lib/library/healthReport";
import { songKey } from "@/lib/library/songSwaps";
import { changeLibrary, removeFromLibrary } from "@/store/actions/libraryActions";
import { ignoreIssues, listAgain } from "@/store/actions/libraryHealthActions";
import { editSong } from "@/store/actions/songEditActions";
import { showToast } from "@/store/actions/uiActions";
import { useLibraryHealthStore } from "@/store/libraryHealthStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import type { HealthIssueType, Song } from "@/types/song";
import { SettingLine } from "./SettingLine";
import { SongEditDialog } from "./SongEditDialog";
import styles from "./Storage.module.css";
import { StorageSection } from "./StorageSection";

/** 重复的在上面单独一段；这里是缺东西的，要紧的在前 */
const GAPS: readonly (readonly [HealthIssueType, string, string])[] = [
  ["missing_file", "找不到文件", "重新导入一遍，或者拿掉"],
  ["low_quality", "时长不对", "多半是文件坏了。能放就改一下时长，放不了就拿掉"],
  ["missing_metadata", "缺歌名或歌手", "补上才搜得到"],
  ["missing_cover", "没有封面", "加一张，不加会用歌名的头一个字代替"],
  ["oversized_cover", "封面太大", "换一张小一点的，省地方"],
  ["missing_lyrics", "没有歌词", "只看导入的歌。贴一份，或者放这首歌时去「找歌词」"],
];
const BROKEN: ReadonlySet<HealthIssueType> = new Set(["missing_file", "low_quality"]);

interface GapListProps {
  issues: HealthIssue[];
  byId: ReadonlyMap<string, Song>;
  onEdit: (song: Song) => void;
}

function GapList({ issues, byId, onEdit }: GapListProps) {
  const shown = useGradualCount(issues.length);
  return (
    <ul>
      {issues.slice(0, shown).map(({ id, songId, type }) => {
        const song = byId.get(songId);
        if (!song) return null;
        const title = song.title || "没有歌名";
        return (
          <li key={id} className={styles.bad}>
            <span className={styles.cover}>
              <CoverImage
                src={song.cover}
                alt=""
                fill
                size="sm"
                sizes="52px"
                className="object-cover"
              />
            </span>
            <div>
              <b title={title}>{title}</b>
              <p>{song.artist || "没有歌手"}</p>
            </div>
            <span className={styles.words}>
              {type !== "missing_file" && (
                <Word aria-label={`编辑《${title}》`} onClick={() => onEdit(song)}>
                  编辑
                </Word>
              )}
              {BROKEN.has(type) && (
                <Word aria-label={`拿掉《${title}》`} onClick={() => removeFromLibrary(song)}>
                  拿掉
                </Word>
              )}
              <Word
                aria-label={`《${title}》不用管`}
                onClick={() => ignoreIssues([id], `《${title}》不再列在这里`)}
              >
                不用管
              </Word>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function saveReport(ignored: string[], songs: Song[]): void {
  const report = new Blob([JSON.stringify(generateHealthReport(songs, ignored), null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(report);
  const link = document.createElement("a");
  link.href = url;
  link.download = `曲库检查 ${new Date().toLocaleDateString("sv")}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

/** 缺封面、缺歌词、缺歌手、时长不对的歌。曲库一变就重新数，不用点「开始检查」 */
export function SongGaps() {
  const songs = usePlaylistStore(selectSongs);
  const ignored = useLibraryHealthStore((state) => state.ignoredIssueIds);
  const isAuto = useLibraryHealthStore((state) => state.autoScan);
  const setAuto = useLibraryHealthStore((state) => state.setAutoScan);
  const [open, setOpen] = useState<HealthIssueType | null>(null);
  const [editing, setEditing] = useState<Song | null>(null);
  const stopEditing = useCallback(() => setEditing(null), []);

  const byId = useMemo(() => new Map(songs.map((song) => [song.id, song])), [songs]);
  const report = useMemo(() => generateHealthReport(songs, ignored), [songs, ignored]);
  const groups = GAPS.flatMap(([type, name, how]) => {
    const issues = report.issueGroups[type]?.issues;
    return issues ? { type, name, how, issues } : [];
  });
  const count = new Set(groups.flatMap(({ issues }) => issues.map(({ songId }) => songId))).size;
  /** 标过不用管、现在也还缺着的 */
  const hidden = useMemo(() => {
    const marked = new Set(ignored);
    const kinds = new Set(GAPS.map(([type]) => type));
    if (marked.size === 0) return [];
    return generateHealthReport(songs)
      .issues.filter(({ id, type }) => marked.has(id) && kinds.has(type))
      .map(({ id }) => id);
  }, [songs, ignored]);

  return (
    <StorageSection place="gaps" className={styles.block}>
      <h2 className={styles.head}>
        {songs.length === 0
          ? "曲库里还没有歌"
          : count > 0
            ? `${count} 首歌缺点东西`
            : "每首歌都是齐的"}
      </h2>
      {songs.length > 0 && (
        <p className={styles.soft}>
          看的是歌名、歌手、封面、歌词、时长和文件。
          {count > 0 && "补上一样就少一样，不想补的点「不用管」。"}
        </p>
      )}
      <div className={styles.gaps}>
        {groups.map(({ type, name, how, issues }) => {
          const isOpen = open === type;
          return (
            <React.Fragment key={type}>
              <SettingLine title={`${name}，${issues.length} 首`} note={how}>
                {isOpen && issues.length > 1 && (
                  <Word
                    onClick={() =>
                      ignoreIssues(
                        issues.map(({ id }) => id),
                        `「${name}」的 ${issues.length} 首不再列在这里`
                      )
                    }
                  >
                    都不用管
                  </Word>
                )}
                {isOpen && type === "missing_file" && issues.length > 1 && (
                  <AskFirst
                    label="都拿掉"
                    question={`从曲库拿掉这 ${issues.length} 首。歌单和喜欢的歌里的也一起拿掉。`}
                    yes={`拿掉 ${issues.length} 首`}
                    onYes={() => {
                      const gone = issues.flatMap(({ songId }) => byId.get(songId) ?? []);
                      changeLibrary(
                        new Map(gone.map((song) => [songKey(song), null])),
                        `已从曲库拿掉 ${gone.length} 首`
                      );
                    }}
                  />
                )}
                <Word
                  aria-expanded={isOpen}
                  aria-label={isOpen ? `收起「${name}」` : `看看哪些${name}`}
                  onClick={() => setOpen(isOpen ? null : type)}
                >
                  {isOpen ? "收起" : "看是哪些"}
                </Word>
              </SettingLine>
              {isOpen && <GapList issues={issues} byId={byId} onEdit={setEditing} />}
            </React.Fragment>
          );
        })}
      </div>
      <SwitchRow
        label="曲库有变化时自动看一遍"
        note="导入或改动以后悄悄看，有新问题才说一声"
        checked={isAuto}
        onChange={setAuto}
      />
      {(hidden.length > 0 || songs.length > 0) && (
        <div className={styles.act}>
          {songs.length > 0 && (
            <Word onClick={() => saveReport(ignored, songs)}>把结果存成文件</Word>
          )}
          {hidden.length > 0 && (
            <Word onClick={() => listAgain(hidden)}>重新列出不用管的 {hidden.length} 条</Word>
          )}
        </div>
      )}
      {editing && (
        <SongEditDialog
          song={editing}
          onSave={(song) => {
            setEditing(null);
            void editSong(song.id, song).then(
              (isSaved) => isSaved && showToast(`《${song.title}》改好了`, "success")
            );
          }}
          onClose={stopEditing}
        />
      )}
    </StorageSection>
  );
}
