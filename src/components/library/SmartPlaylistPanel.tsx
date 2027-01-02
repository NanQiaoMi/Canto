"use client";

import React, { useMemo, useState } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { CoverStack } from "@/components/library/CoverStack";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { FileDrop } from "@/components/paper/FileDrop";
import { SideSheet, SongRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import { useEmotionStore } from "@/store/emotionStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { appendSongsToQueue, playQueue, setPlaybackQueue } from "@/store/actions/playbackActions";
import {
  useSmartPlaylistStore,
  type PlaylistExportFormat,
  type SmartPlaylist,
  type SmartPlaylistRule,
  type SmartPlaylistType,
} from "@/store/smartPlaylistStore";
import { toast } from "@/components/shared/GlassToast";
import {
  buildSmartPlaylistRule,
  DEFAULT_SMART_PLAYLIST_RULE_DRAFT,
  describeSmartPlaylistRule,
  getSmartPlaylistOperatorOptions,
  isNumericField,
  normalizeSmartPlaylistOperator,
  SMART_PLAYLIST_FIELD_OPTIONS,
} from "@/lib/library/smartPlaylistRules";
import {
  matchPlaylist,
  parsePlaylistFile,
  PLAYLIST_FILES,
  playlistFormatOf,
  type PlaylistFileFormat,
  type PlaylistMatch,
} from "@/lib/library/playlistImport";
import { decodeText } from "@/lib/text/decodeText";
import { peekListeningHistory } from "@/lib/stats/listeningHistory";
import { evaluateSmartPlaylistRules } from "@/lib/smart-playlist/ruleEngine";
import type { Song } from "@/types/song";

interface SmartPlaylistPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

type TabId = "system" | "custom" | "import";

type RuleField = SmartPlaylistRule["field"];

const TABS: readonly (readonly [TabId, string])[] = [
  ["system", "现成的"],
  ["custom", "自己定规则"],
  ["import", "导入导出"],
];

const EMOTION_OPTIONS = [
  { value: "Q1", label: "欢快有劲" },
  { value: "Q2", label: "激烈紧张" },
  { value: "Q3", label: "低沉忧伤" },
  { value: "Q4", label: "平静舒服" },
];

const FORMAT_OPTIONS: { value: PlaylistExportFormat; label: string; ext: string; type: string }[] =
  [
    { value: "m3u", label: "M3U", ext: "m3u", type: "audio/x-mpegurl" },
    { value: "m3u8", label: "M3U8", ext: "m3u8", type: "audio/x-mpegurl" },
    { value: "pls", label: "PLS", ext: "pls", type: "audio/x-scpls" },
    { value: "xspf", label: "XSPF", ext: "xspf", type: "application/xspf+xml" },
    { value: "wpl", label: "WPL", ext: "wpl", type: "application/vnd.ms-wpl" },
    { value: "txt", label: "TXT", ext: "txt", type: "text/plain" },
  ];

/** 系统歌单的显示文案；store 里的原始名称不动，避免影响已保存的数据。 */
const SYSTEM_PLAYLIST_COPY: Record<string, { name: string; description: string }> = {
  "recently-added": { name: "最近添加", description: "最近 30 天加入曲库的歌曲" },
  "recently-played": { name: "最近播放", description: "来自最近放过的歌" },
  "most-played": { name: "播放最多", description: "播放次数最多的 50 首" },
  "least-played": { name: "播放最少", description: "播放次数最少的歌曲" },
  favorites: { name: "常听的歌", description: "听歌统计里排在前面的歌" },
  "never-played": { name: "从未播放", description: "还没有播放记录的歌曲" },
  "emotion-energetic": { name: "欢快有劲", description: "情绪标记偏欢快的歌" },
  "emotion-calm": { name: "平静舒服", description: "情绪标记偏平静的歌" },
};

function optionLabel(options: { value: string; label: string }[], value: string) {
  return options.find((option) => option.value === value)?.label ?? value;
}

function nextRuleId() {
  return `rule-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function playlistSummary(playlist: SmartPlaylist) {
  if (playlist.rules.length === 0) return "还没有规则，会包含全部歌曲";
  return `${playlist.rules.length} 条规则`;
}

function playSongs(songs: Song[]) {
  if (songs.length === 0) {
    toast.info("现在没有合条件的歌");
    return;
  }
  setPlaybackQueue(songs);
  playQueue(songs, 0);
  toast.success(`${songs.length} 首歌加到了「接着放」`);
}

export const SmartPlaylistPanel: React.FC<SmartPlaylistPanelProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<TabId>("system");
  const library = usePlaylistStore(selectSongs);
  // 曲库里的歌自己不记放过几次，次数以听歌记录为准；每次打开现读
  const songs = useMemo(() => {
    const history = isOpen ? peekListeningHistory() : {};
    return library.map((song) => {
      const playCount = history[song.id]?.playCount;
      return playCount ? { ...song, playCount } : song;
    });
  }, [isOpen, library]);
  const emotionMap = useEmotionStore((state) => state.emotionMap);
  const customPlaylists = useSmartPlaylistStore((state) => state.customPlaylists);
  const createSmartPlaylist = useSmartPlaylistStore((state) => state.createSmartPlaylist);
  const deleteSmartPlaylist = useSmartPlaylistStore((state) => state.deleteSmartPlaylist);
  const addRule = useSmartPlaylistStore((state) => state.addRule);
  const deleteRule = useSmartPlaylistStore((state) => state.deleteRule);
  const generatePlaylist = useSmartPlaylistStore((state) => state.generatePlaylist);
  const exportPlaylist = useSmartPlaylistStore((state) => state.exportPlaylist);
  const getDefaultSmartPlaylists = useSmartPlaylistStore((state) => state.getDefaultSmartPlaylists);

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="智能歌单" width={700}>
      <p className={sheetStyles.sub}>按规则从曲库 {songs.length} 首歌里挑，挑好直接放。</p>
      <div className="mt-4 shrink-0">
        <TextTabs label="智能歌单" value={activeTab} options={TABS} onChange={setActiveTab} />
      </div>
      <div className={`${sheetStyles.body} custom-scrollbar pb-6 pt-3`}>
        {activeTab === "system" && (
          <SystemPlaylistsTab
            songs={songs}
            emotionMap={emotionMap}
            generatePlaylist={generatePlaylist}
            getDefaultPlaylists={getDefaultSmartPlaylists}
          />
        )}
        {activeTab === "custom" && (
          <CustomRulesTab
            songs={songs}
            emotionMap={emotionMap}
            playlists={customPlaylists}
            createSmartPlaylist={createSmartPlaylist}
            deleteSmartPlaylist={deleteSmartPlaylist}
            addRule={addRule}
            deleteRule={deleteRule}
            generatePlaylist={generatePlaylist}
          />
        )}
        {activeTab === "import" && (
          <ImportExportTab songs={songs} exportPlaylist={exportPlaylist} />
        )}
      </div>
    </SideSheet>
  );
};

function SystemPlaylistsTab({
  songs,
  emotionMap,
  generatePlaylist,
  getDefaultPlaylists,
}: {
  songs: Song[];
  emotionMap: Record<string, { x: number; y: number } | undefined>;
  generatePlaylist: (
    playlist: SmartPlaylist,
    songs: Song[],
    inputs?: { emotions?: typeof emotionMap }
  ) => Song[];
  getDefaultPlaylists: () => SmartPlaylist[];
}) {
  const lists = useMemo(
    () =>
      getDefaultPlaylists().map((playlist) => ({
        id: playlist.id,
        copy: SYSTEM_PLAYLIST_COPY[playlist.id] ?? playlist,
        matched: generatePlaylist(playlist, songs, { emotions: emotionMap }),
      })),
    [emotionMap, generatePlaylist, getDefaultPlaylists, songs]
  );
  const filled = lists.filter(({ matched }) => matched.length > 0);
  const empty = lists.filter(({ matched }) => matched.length === 0);

  return (
    <>
      {filled.map(({ id, copy, matched }) => (
        <SongRow
          key={id}
          lead={<CoverStack songs={matched} />}
          title={copy.name}
          note={copy.description}
          meta={<Word>放这 {matched.length} 首</Word>}
          onClick={() => playSongs(matched)}
        />
      ))}
      {empty.length > 0 && (
        <>
          <h3 className={sheetStyles.group}>还没有符合的歌</h3>
          {empty.map(({ id, copy }) => (
            <SongRow key={id} noCover title={copy.name} note={copy.description} />
          ))}
        </>
      )}
    </>
  );
}

function CustomRulesTab({
  songs,
  emotionMap,
  playlists,
  createSmartPlaylist,
  deleteSmartPlaylist,
  addRule,
  deleteRule,
  generatePlaylist,
}: {
  songs: Song[];
  emotionMap: Record<string, { x: number; y: number } | undefined>;
  playlists: SmartPlaylist[];
  createSmartPlaylist: (
    name: string,
    type: SmartPlaylistType,
    rules?: SmartPlaylistRule[]
  ) => SmartPlaylist;
  deleteSmartPlaylist: (id: string) => void;
  addRule: (playlistId: string, rule: SmartPlaylistRule) => void;
  deleteRule: (playlistId: string, ruleId: string) => void;
  generatePlaylist: (
    playlist: SmartPlaylist,
    songs: Song[],
    inputs?: { emotions?: typeof emotionMap }
  ) => Song[];
}) {
  const [newPlaylistName, setNewPlaylistName] = useState("专注时听");
  const [selectedId, setSelectedId] = useState<string | null>(playlists[0]?.id ?? null);
  const [draftRule, setDraftRule] = useState<Omit<SmartPlaylistRule, "id">>(
    DEFAULT_SMART_PLAYLIST_RULE_DRAFT
  );

  const selectedPlaylist =
    playlists.find((playlist) => playlist.id === selectedId) || playlists[0] || null;
  const matchedById = useMemo(
    () =>
      new Map(
        playlists.map((playlist) => [
          playlist.id,
          generatePlaylist(playlist, songs, { emotions: emotionMap }),
        ])
      ),
    [emotionMap, generatePlaylist, playlists, songs]
  );
  const preview = (selectedPlaylist && matchedById.get(selectedPlaylist.id)) || [];
  const draftPreviewCount = useMemo(() => {
    const normalizedDraft = buildSmartPlaylistRule("draft-rule", draftRule);

    return songs.filter((song) => evaluateSmartPlaylistRules(song, [normalizedDraft], emotionMap))
      .length;
  }, [draftRule, emotionMap, songs]);

  const createPlaylist = () => {
    const name = newPlaylistName.trim();
    if (!name) {
      toast.warning("先给歌单起个名字");
      return;
    }
    const playlist = createSmartPlaylist(name, "custom");
    setSelectedId(playlist.id);
    setNewPlaylistName("");
    toast.success(`「${name}」建好了，加上条件就会自己挑歌`);
  };

  const updateDraftField = (field: RuleField) => {
    setDraftRule((current) => ({
      ...current,
      field,
      // 换到添加时间先给「最近」；字和数字不能互相留着用
      operator:
        field === "addedTime"
          ? "lessThan"
          : normalizeSmartPlaylistOperator(field, current.operator),
      value:
        field === "emotion"
          ? "Q1"
          : isNumericField(field) || isNumericField(current.field) || current.field === "emotion"
            ? ""
            : current.value,
    }));
  };

  const saveRule = () => {
    if (!selectedPlaylist) {
      toast.warning("先建一张歌单，再加条件");
      return;
    }
    if (draftRule.value === "") {
      toast.warning("条件还没填完");
      return;
    }
    if (isNumericField(draftRule.field) && !(Number(draftRule.value) >= 0)) {
      toast.warning("这一项要填数字");
      return;
    }
    addRule(selectedPlaylist.id, buildSmartPlaylistRule(nextRuleId(), draftRule));
    setDraftRule(DEFAULT_SMART_PLAYLIST_RULE_DRAFT);
    toast.success("条件加上了");
  };

  const operator = normalizeSmartPlaylistOperator(draftRule.field, draftRule.operator);
  const valueOptions = draftRule.field === "emotion" ? EMOTION_OPTIONS : null;

  return (
    <>
      <form
        className="flex items-end gap-5 pb-4 pt-2"
        onSubmit={(event) => {
          event.preventDefault();
          createPlaylist();
        }}
      >
        <input
          value={newPlaylistName}
          onChange={(event) => setNewPlaylistName(event.target.value)}
          aria-label="新歌单的名字"
          placeholder="新歌单的名字"
          className={`${sheetStyles.field} min-w-0 flex-1`}
        />
        <Word type="submit">新建歌单</Word>
      </form>
      {playlists.map((playlist) => (
        <SongRow
          key={playlist.id}
          lead={<CoverStack songs={matchedById.get(playlist.id) ?? []} />}
          title={playlist.name}
          note={playlistSummary(playlist)}
          current={selectedPlaylist?.id === playlist.id}
          onClick={() => setSelectedId(playlist.id)}
        />
      ))}

      {!selectedPlaylist ? (
        <EmptyNote
          art="record"
          title="还没有自己定的歌单"
          hint="在上面写个名字，点「新建歌单」，再告诉它要挑什么样的歌。"
        />
      ) : (
        <>
          <div className={`${sheetStyles.now} mt-4 flex-wrap`}>
            <div className="min-w-0 flex-1">
              <b className={sheetStyles.big}>{selectedPlaylist.name}</b>
              <p className="mt-1">挑中了 {preview.length} 首</p>
            </div>
            <button
              type="button"
              onClick={() => playSongs(preview)}
              disabled={preview.length === 0}
              className={sheetStyles.solid}
            >
              播放
            </button>
            <Word
              onClick={() => {
                deleteSmartPlaylist(selectedPlaylist.id);
                setSelectedId(null);
                toast.success(`「${selectedPlaylist.name}」删掉了，曲库里的歌都在`);
              }}
            >
              删除歌单
            </Word>
          </div>

          <h3 className={sheetStyles.group}>规则</h3>
          {selectedPlaylist.rules.length === 0 && (
            <p className="text-soft">还没有规则，现在会包含全部歌曲。</p>
          )}
          {selectedPlaylist.rules.map((rule) => (
            <div key={rule.id} className={`${sheetStyles.row} !min-h-[52px] justify-between`}>
              <span className="min-w-0 truncate">
                {describeSmartPlaylistRule(rule)[0]}{" "}
                <b>
                  {rule.field === "emotion"
                    ? optionLabel(EMOTION_OPTIONS, String(rule.value))
                    : describeSmartPlaylistRule(rule)[1]}
                </b>
              </span>
              <Word onClick={() => deleteRule(selectedPlaylist.id, rule.id)}>去掉</Word>
            </div>
          ))}

          <h3 className={sheetStyles.group}>加一条规则</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={draftRule.field}
              onChange={(event) => updateDraftField(event.target.value as RuleField)}
              aria-label="看歌曲的哪一项"
              className={sheetStyles.box}
            >
              {SMART_PLAYLIST_FIELD_OPTIONS.map((field) => (
                <option key={field.value} value={field.value}>
                  {field.label}
                </option>
              ))}
            </select>
            <select
              value={operator}
              onChange={(event) =>
                setDraftRule((current) => ({
                  ...current,
                  operator: event.target.value as SmartPlaylistRule["operator"],
                }))
              }
              aria-label="怎么比"
              className={sheetStyles.box}
            >
              {getSmartPlaylistOperatorOptions(draftRule.field).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {valueOptions ? (
              <select
                value={String(draftRule.value)}
                onChange={(event) =>
                  setDraftRule((current) => ({ ...current, value: event.target.value }))
                }
                aria-label="和什么比"
                className={sheetStyles.box}
              >
                {valueOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={String(draftRule.value)}
                onChange={(event) =>
                  setDraftRule((current) => ({ ...current, value: event.target.value }))
                }
                aria-label="和什么比"
                inputMode={isNumericField(draftRule.field) ? "numeric" : undefined}
                placeholder={
                  draftRule.field === "addedTime"
                    ? "几天，比如 30"
                    : isNumericField(draftRule.field)
                      ? "填数字"
                      : "填一个词"
                }
                className={sheetStyles.box}
              />
            )}
          </div>
          <div className={`${sheetStyles.acts} mt-4 items-center`}>
            <Word onClick={saveRule}>加上这条</Word>
            <span className="text-soft">单看这条，曲库里有 {draftPreviewCount} 首符合</span>
          </div>
        </>
      )}
    </>
  );
}

function ImportExportTab({
  songs,
  exportPlaylist,
}: {
  songs: Song[];
  exportPlaylist: (songs: Song[], format: PlaylistExportFormat) => string;
}) {
  const [exportFormat, setExportFormat] = useState<PlaylistExportFormat>("m3u");

  const exportCurrent = () => {
    const format = FORMAT_OPTIONS.find((item) => item.value === exportFormat) || FORMAT_OPTIONS[0];
    const content = exportPlaylist(songs, exportFormat);
    const blob = new Blob([content], { type: format.type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `playlist.${format.ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`歌单存成 ${format.label} 文件了`);
  };

  return (
    <>
      <h3 className={`${sheetStyles.group} !mt-3`}>导出曲库</h3>
      <p className="text-soft">
        把曲库里的 {songs.length} 首歌存成一个歌单文件，别的播放器也能打开。
      </p>
      <div className={`${sheetStyles.acts} mt-3 items-center`}>
        <FormatSelect value={exportFormat} options={FORMAT_OPTIONS} onChange={setExportFormat} />
        <button
          type="button"
          onClick={exportCurrent}
          disabled={songs.length === 0}
          className={sheetStyles.solid}
        >
          导出
        </button>
      </div>

      <h3 className={sheetStyles.group}>导入歌单</h3>
      <ImportPlaylist songs={songs} />
    </>
  );
}

/** 没找到的先写这么几首，再多只说数 */
const FEW_MISSED = 12;

/** 选一个歌单文件，或者把内容贴进来，先看找到几首，再决定加不加 */
function ImportPlaylist({ songs }: { songs: Song[] }) {
  const [found, setFound] = useState<(PlaylistMatch & { name: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPasting, setIsPasting] = useState(false);
  const [text, setText] = useState("");

  const look = (name: string, content: string, format: PlaylistFileFormat | null) => {
    const entries = format ? parsePlaylistFile(content, format) : [];
    setFound(entries.length > 0 ? { ...matchPlaylist(entries, songs), name } : null);
    setError(
      entries.length > 0
        ? null
        : `${name}里没读到歌。认得的有 M3U、M3U8、PLS、XSPF、WPL，和一行一首「歌手 - 歌名」的 TXT`
    );
  };
  const readFile = async (file: File) => {
    const name = `「${file.name}」`;
    try {
      const content = decodeText(await file.arrayBuffer());
      look(name, content, playlistFormatOf(file.name, content));
    } catch {
      setFound(null);
      setError(`${name}打不开，看看它还在不在原来的地方，再选一次`);
    }
  };
  const total = found ? found.songs.length + found.missed.length : 0;

  return (
    <>
      <FileDrop
        title="歌单文件"
        files="M3U、M3U8、PLS、XSPF、WPL 或 TXT 文件"
        note="只认曲库里已经有的歌。"
        accept={PLAYLIST_FILES.map((format) => `.${format}`).join()}
        label="选择歌单文件"
        onFile={(file) => void readFile(file)}
      />
      {error && (
        <p role="alert" className={`${sheetStyles.notice} mt-4 text-danger`}>
          {error}
        </p>
      )}
      {found && (
        <div role="status" className={`${sheetStyles.notice} mt-4`}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <b className="min-w-0 flex-1 basis-56 text-[18px]">
              {found.songs.length > 0
                ? `${found.name}里 ${total} 首，曲库里找到 ${found.songs.length} 首`
                : `${found.name}里 ${total} 首，曲库里一首都没有`}
            </b>
            {found.songs.length > 0 && (
              <Word
                onClick={() => {
                  appendSongsToQueue(found.songs);
                  toast.success(`${found.songs.length} 首歌加到了「接着放」`);
                }}
              >
                加到「接着放」
              </Word>
            )}
          </div>
          {found.missed.length > 0 && (
            <p className="mt-1 text-soft">
              没找到的：{found.missed.slice(0, FEW_MISSED).join("、")}
              {found.missed.length > FEW_MISSED && `，还有 ${found.missed.length - FEW_MISSED} 首`}
            </p>
          )}
        </div>
      )}
      <Word
        className="mt-5 self-start"
        aria-expanded={isPasting}
        onClick={() => setIsPasting(!isPasting)}
      >
        没有文件，直接贴内容
      </Word>
      {isPasting && (
        <>
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            aria-label="歌单内容"
            placeholder="一行一首，例如：歌手 - 歌名"
            className={`${sheetStyles.box} mt-3 h-36 flex-none resize-none`}
          />
          <Word
            className="mt-3 self-start"
            disabled={!text.trim()}
            onClick={() => look("贴的内容", text, playlistFormatOf("", text) ?? "txt")}
          >
            找出这些歌
          </Word>
        </>
      )}
    </>
  );
}

function FormatSelect({
  value,
  options,
  onChange,
}: {
  value: PlaylistExportFormat;
  options: { value: PlaylistExportFormat; label: string }[];
  onChange: (value: PlaylistExportFormat) => void;
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value as PlaylistExportFormat)}
      aria-label="歌单格式"
      className={`${sheetStyles.box} !w-auto`}
    >
      {options.map((format) => (
        <option key={format.value} value={format.value}>
          {format.label} 格式
        </option>
      ))}
    </select>
  );
}
