"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Download,
  FileInput,
  ListMusic,
  Play,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useEmotionStore } from "@/store/emotionStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { playQueue, setPlaybackQueue } from "@/store/actions/playbackActions";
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
  getSmartPlaylistOperatorOptions,
  normalizeSmartPlaylistOperator,
  SMART_PLAYLIST_FIELD_OPTIONS,
  SMART_PLAYLIST_OPERATOR_OPTIONS,
} from "@/lib/library/smartPlaylistRules";
import { evaluateSmartPlaylistRules } from "@/lib/smart-playlist/ruleEngine";
import type { Song } from "@/types/song";

interface SmartPlaylistPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

type TabId = "system" | "custom" | "import";

type RuleField = SmartPlaylistRule["field"];

const TAB_ITEMS: { id: TabId; label: string }[] = [
  { id: "system", label: "系统歌单" },
  { id: "custom", label: "自定义规则" },
  { id: "import", label: "导入导出" },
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
  favorites: { name: "统计常听", description: "听歌统计中排名靠前的歌曲" },
  "never-played": { name: "从未播放", description: "还没有播放记录的歌曲" },
  "emotion-energetic": { name: "活力情绪（Q1）", description: "积极、高能量的歌曲" },
  "emotion-calm": { name: "平静情绪（Q4）", description: "积极、低能量的歌曲" },
};

function optionLabel(options: { value: string; label: string }[], value: string) {
  return options.find((option) => option.value === value)?.label ?? value;
}

function nextRuleId() {
  return `rule-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function playlistSummary(playlist: SmartPlaylist) {
  if (playlist.rules.length === 0) return "暂无规则";
  return `${playlist.rules.length} 条规则`;
}

function playSongs(songs: Song[]) {
  if (songs.length === 0) {
    toast.info("没有匹配的歌曲");
    return;
  }
  setPlaybackQueue(songs);
  playQueue(songs, 0);
  toast.success(`${songs.length} 首歌加到了「接着放」`);
}

export const SmartPlaylistPanel: React.FC<SmartPlaylistPanelProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<TabId>("system");
  const songs = usePlaylistStore(selectSongs);
  const emotionMap = useEmotionStore((state) => state.emotionMap);
  const customPlaylists = useSmartPlaylistStore((state) => state.customPlaylists);
  const createSmartPlaylist = useSmartPlaylistStore((state) => state.createSmartPlaylist);
  const deleteSmartPlaylist = useSmartPlaylistStore((state) => state.deleteSmartPlaylist);
  const addRule = useSmartPlaylistStore((state) => state.addRule);
  const deleteRule = useSmartPlaylistStore((state) => state.deleteRule);
  const generatePlaylist = useSmartPlaylistStore((state) => state.generatePlaylist);
  const exportPlaylist = useSmartPlaylistStore((state) => state.exportPlaylist);
  const importPlaylist = useSmartPlaylistStore((state) => state.importPlaylist);
  const getDefaultSmartPlaylists = useSmartPlaylistStore((state) => state.getDefaultSmartPlaylists);

  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.98, opacity: 0 }}
        transition={{ type: "spring", damping: 26, stiffness: 300 }}
        onClick={(event) => event.stopPropagation()}
        className="relative flex max-h-[86vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/92 shadow-2xl backdrop-blur-2xl"
      >
        <header className="flex items-center justify-between border-b border-white/10 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-surface-content text-fg-secondary">
              <ListMusic className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-white">智能歌单</h2>
              <p className="text-sm text-white/50">
                用系统歌单、自定义规则或歌单文件生成接着放的歌
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white/70 transition-colors hover:bg-white/20 hover:text-white"
            aria-label="关闭智能歌单"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <nav className="flex border-b border-white/10">
          {TAB_ITEMS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 px-4 py-3 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? "border-b-2 border-emphasis bg-white/5 text-white"
                  : "text-white/55 hover:bg-white/5 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <main className="min-h-0 flex-1 overflow-y-auto p-5 custom-scrollbar">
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
            <ImportExportTab
              songs={songs}
              exportPlaylist={exportPlaylist}
              importPlaylist={importPlaylist}
            />
          )}
        </main>
      </motion.div>
    </motion.div>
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
  const playlists = getDefaultPlaylists();

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-white">系统歌单</h3>
          <p className="text-sm text-white/50">根据曲库、播放历史、统计和情绪标记自动生成</p>
        </div>
        <div className="rounded-lg bg-white/5 px-3 py-2 text-sm text-white/60">
          共 {songs.length} 首
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {playlists.map((playlist) => {
          const preview = generatePlaylist(playlist, songs, { emotions: emotionMap });
          const copy = SYSTEM_PLAYLIST_COPY[playlist.id] ?? playlist;
          return (
            <section
              key={playlist.id}
              className="rounded-xl border border-white/10 bg-white/[0.04] p-4"
            >
              <div className="mb-4 flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-content text-fg-secondary">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="truncate font-semibold text-white">{copy.name}</h4>
                  <p className="mt-1 text-sm text-white/50">{copy.description}</p>
                </div>
              </div>
              <div className="mb-4 flex items-center justify-between rounded-lg bg-black/20 px-3 py-2 text-sm text-white/60">
                <span>匹配歌曲</span>
                <span className="font-semibold text-white">{preview.length}</span>
              </div>
              <button
                onClick={() => playSongs(preview)}
                disabled={preview.length === 0}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emphasis px-4 py-2 text-sm font-semibold text-emphasis-contrast transition-colors hover:bg-white/90 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/40"
              >
                <Play className="h-4 w-4" />
                播放
              </button>
            </section>
          );
        })}
      </div>
    </div>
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
  const preview = useMemo(
    () =>
      selectedPlaylist ? generatePlaylist(selectedPlaylist, songs, { emotions: emotionMap }) : [],
    [emotionMap, generatePlaylist, selectedPlaylist, songs]
  );
  const draftPreviewCount = useMemo(() => {
    const normalizedDraft = buildSmartPlaylistRule("draft-rule", draftRule);

    return songs.filter((song) => evaluateSmartPlaylistRules(song, [normalizedDraft], emotionMap))
      .length;
  }, [draftRule, emotionMap, songs]);

  const createPlaylist = () => {
    const name = newPlaylistName.trim();
    if (!name) {
      toast.warning("请输入歌单名称");
      return;
    }
    const playlist = createSmartPlaylist(name, "custom");
    setSelectedId(playlist.id);
    setNewPlaylistName("");
    toast.success("已创建歌单");
  };

  const updateDraftField = (field: RuleField) => {
    setDraftRule((current) => ({
      ...current,
      field,
      operator: normalizeSmartPlaylistOperator(field, current.operator),
      value: field === "emotion" ? "Q1" : current.value,
    }));
  };

  const saveRule = () => {
    if (!selectedPlaylist) {
      toast.warning("请先创建歌单");
      return;
    }
    if (draftRule.value === "") {
      toast.warning("请输入规则的值");
      return;
    }
    addRule(selectedPlaylist.id, buildSmartPlaylistRule(nextRuleId(), draftRule));
    setDraftRule(DEFAULT_SMART_PLAYLIST_RULE_DRAFT);
    toast.success("已添加规则");
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[280px_1fr]">
      <aside className="space-y-4">
        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-white/45">
            新建歌单
          </label>
          <div className="flex gap-2">
            <input
              value={newPlaylistName}
              onChange={(event) => setNewPlaylistName(event.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-white outline-none focus:border-white/40"
              placeholder="歌单名称"
            />
            <button
              onClick={createPlaylist}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emphasis text-emphasis-contrast hover:bg-white/90"
              aria-label="创建歌单"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {playlists.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 p-5 text-center text-sm text-white/45">
              还没有自定义歌单
            </div>
          ) : (
            playlists.map((playlist) => (
              <button
                key={playlist.id}
                onClick={() => setSelectedId(playlist.id)}
                className={`w-full rounded-xl border p-3 text-left transition-colors ${
                  selectedPlaylist?.id === playlist.id
                    ? "border-white/40 bg-white/10"
                    : "border-white/10 bg-white/[0.04] hover:bg-white/[0.07]"
                }`}
              >
                <div className="font-medium text-white">{playlist.name}</div>
                <div className="mt-1 text-xs text-white/45">{playlistSummary(playlist)}</div>
              </button>
            ))
          )}
        </div>
      </aside>

      <section className="space-y-5">
        {!selectedPlaylist ? (
          <div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-white/50">
            先创建一个歌单，再添加规则
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-4">
              <div>
                <h3 className="text-lg font-semibold text-white">{selectedPlaylist.name}</h3>
                <p className="text-sm text-white/50">
                  共 {songs.length} 首，匹配 {preview.length} 首
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => playSongs(preview)}
                  disabled={preview.length === 0}
                  className="inline-flex items-center gap-2 rounded-lg bg-emphasis px-3 py-2 text-sm font-semibold text-emphasis-contrast hover:bg-white/90 disabled:bg-white/10 disabled:text-white/40"
                >
                  <Play className="h-4 w-4" />
                  播放
                </button>
                <button
                  onClick={() => {
                    deleteSmartPlaylist(selectedPlaylist.id);
                    setSelectedId(null);
                    toast.success("已删除歌单");
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-red-500/15 px-3 py-2 text-sm font-semibold text-red-200 hover:bg-red-500/25"
                >
                  <Trash2 className="h-4 w-4" />
                  删除
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Save className="h-4 w-4 text-fg-secondary" />
                  添加规则
                </div>
                <div className="rounded-lg border border-line bg-surface-content px-3 py-2 text-right">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-fg-tertiary">
                    规则预览
                  </div>
                  <div className="text-sm font-semibold text-white">
                    匹配 {draftPreviewCount} 首歌曲
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_1fr_auto]">
                <select
                  value={draftRule.field}
                  onChange={(event) => updateDraftField(event.target.value as RuleField)}
                  className="rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-white outline-none focus:border-white/40"
                >
                  {SMART_PLAYLIST_FIELD_OPTIONS.map((field) => (
                    <option key={field.value} value={field.value}>
                      {field.label}
                    </option>
                  ))}
                </select>
                {draftRule.field === "emotion" ? (
                  <select
                    value={String(draftRule.value)}
                    onChange={(event) =>
                      setDraftRule((current) => ({ ...current, value: event.target.value }))
                    }
                    className="rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-white outline-none focus:border-white/40"
                  >
                    <option value="Q1">Q1 积极、高能量</option>
                    <option value="Q2">Q2 消极、高能量</option>
                    <option value="Q3">Q3 消极、低能量</option>
                    <option value="Q4">Q4 积极、低能量</option>
                  </select>
                ) : (
                  <input
                    value={String(draftRule.value)}
                    onChange={(event) =>
                      setDraftRule((current) => ({ ...current, value: event.target.value }))
                    }
                    className="rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-white outline-none focus:border-white/40"
                    placeholder="值"
                  />
                )}
                <button
                  onClick={saveRule}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/15"
                >
                  <Plus className="h-4 w-4" />
                  保存规则
                </button>
              </div>
              <div className="mt-4">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/45">
                  匹配方式
                </div>
                <div className="flex flex-wrap gap-2">
                  {getSmartPlaylistOperatorOptions(draftRule.field).map((operator) => (
                    <button
                      key={operator.value}
                      type="button"
                      onClick={() =>
                        setDraftRule((current) => ({ ...current, operator: operator.value }))
                      }
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        normalizeSmartPlaylistOperator(draftRule.field, draftRule.operator) ===
                        operator.value
                          ? "border-white/40 bg-white/10 text-fg"
                          : "border-white/10 bg-white/5 text-white/55 hover:bg-white/10 hover:text-white"
                      }`}
                      aria-pressed={
                        normalizeSmartPlaylistOperator(draftRule.field, draftRule.operator) ===
                        operator.value
                      }
                    >
                      {operator.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {selectedPlaylist.rules.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 p-5 text-center text-sm text-white/45">
                  还没有规则，目前会匹配全部歌曲
                </div>
              ) : (
                selectedPlaylist.rules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3"
                  >
                    <div className="min-w-0 text-sm text-white/75">
                      <span className="font-semibold text-white">
                        {optionLabel(SMART_PLAYLIST_FIELD_OPTIONS, rule.field)}
                      </span>{" "}
                      {optionLabel(SMART_PLAYLIST_OPERATOR_OPTIONS, rule.operator)}{" "}
                      <span className="font-semibold text-white">{String(rule.value)}</span>
                    </div>
                    <button
                      onClick={() => deleteRule(selectedPlaylist.id, rule.id)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-500/15 text-red-200 hover:bg-red-500/25"
                      aria-label="删除规则"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function ImportExportTab({
  songs,
  exportPlaylist,
  importPlaylist,
}: {
  songs: Song[];
  exportPlaylist: (songs: Song[], format: PlaylistExportFormat) => string;
  importPlaylist: (content: string, format: PlaylistExportFormat, songs: Song[]) => Song[];
}) {
  const [exportFormat, setExportFormat] = useState<PlaylistExportFormat>("m3u");
  const [importFormat, setImportFormat] = useState<PlaylistExportFormat>("m3u");
  const [importText, setImportText] = useState("");
  const [importedCount, setImportedCount] = useState<number | null>(null);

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
    toast.success(`已导出 ${format.label} 歌单`);
  };

  const previewImport = () => {
    const matched = importPlaylist(importText, importFormat, songs);
    setImportedCount(matched.length);
    if (matched.length > 0) {
      setPlaybackQueue(matched);
      toast.success(`${matched.length} 首歌加到了「接着放」`);
    } else {
      toast.info("曲库中没有与导入歌单匹配的歌曲");
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      <section className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
        <div className="mb-4 flex items-center gap-2">
          <Download className="h-4 w-4 text-fg-secondary" />
          <h3 className="font-semibold text-white">导出曲库</h3>
        </div>
        <p className="mb-4 text-sm text-white/50">把当前曲库导出为歌单文件</p>
        <div className="mb-4 flex flex-wrap gap-2">
          {FORMAT_OPTIONS.map((format) => (
            <button
              key={format.value}
              onClick={() => setExportFormat(format.value)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                exportFormat === format.value
                  ? "border-white/40 bg-white/10 text-fg"
                  : "border-white/10 bg-white/5 text-white/55 hover:bg-white/10"
              }`}
            >
              {format.label}
            </button>
          ))}
        </div>
        <button
          onClick={exportCurrent}
          disabled={songs.length === 0}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emphasis px-4 py-2 text-sm font-semibold text-emphasis-contrast hover:bg-white/90 disabled:bg-white/10 disabled:text-white/40"
        >
          <FileInput className="h-4 w-4" />
          导出 {songs.length} 首歌曲
        </button>
      </section>

      <section className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
        <div className="mb-4 flex items-center gap-2">
          <Upload className="h-4 w-4 text-fg-secondary" />
          <h3 className="font-semibold text-white">导入歌单</h3>
        </div>
        <div className="mb-3 flex flex-wrap gap-2">
          {FORMAT_OPTIONS.filter((format) => format.value !== "txt").map((format) => (
            <button
              key={format.value}
              onClick={() => setImportFormat(format.value)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                importFormat === format.value
                  ? "border-white/40 bg-white/10 text-fg"
                  : "border-white/10 bg-white/5 text-white/55 hover:bg-white/10"
              }`}
            >
              {format.label}
            </button>
          ))}
        </div>
        <textarea
          value={importText}
          onChange={(event) => setImportText(event.target.value)}
          className="mb-3 h-36 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30 focus:border-white/40"
          placeholder="在这里粘贴歌单内容"
        />
        <button
          onClick={previewImport}
          disabled={!importText.trim()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/15 disabled:cursor-not-allowed disabled:text-white/35"
        >
          <Upload className="h-4 w-4" />
          匹配并加到接着放
        </button>
        {importedCount !== null && (
          <p className="mt-3 text-sm text-white/50">上次导入匹配 {importedCount} 首歌曲</p>
        )}
      </section>
    </div>
  );
}
