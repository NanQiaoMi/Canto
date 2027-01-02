# 没人用的旧文件清单

2027-01-02 核对，**同一天用户同意后，「可以删」的都删了**，「先留着」的 7 个没动；`default-cover.png` 换成 640 像素的小版本，从 6.0 MB 变成 0.2 MB。下面是删之前的记录，要看旧代码从 Git 找。

查法：从 `src/app` 的每个页面和接口出发，顺着引用（含动态加载和后台程序）走一遍，走不到的就是没人用的。再到 `scripts`、`electron`、检查规则里搜了一遍名字。最初按「没有别的文件引用」找到 24 个；这次连「只被另一个没人用的文件引用」的也算上，所以多了。

| 一组                       | 文件 |   行 | 只测它们的测试 | 建议   |
| -------------------------- | ---: | ---: | -------------: | ------ |
| 旧的悬浮播放器             |   21 | 5119 |              9 | 可以删 |
| 旧的立体歌单架             |    8 | 2479 |              2 | 可以删 |
| 旧的底部播放条             |    6 |  964 |              5 | 可以删 |
| 旧的玻璃按钮、弹窗和设置行 |   20 | 1534 |              5 | 可以删 |
| 旧面板和它们的开关         |   11 | 2066 |              5 | 可以删 |
| 旧的背景和画面             |   11 | 1747 |              2 | 可以删 |
| 后面没人调用的代码         |   19 | 2929 |              6 | 可以删 |
| 先留着                     |    7 | 1108 |              2 | 留着   |

可以删的合计 96 个文件、16838 行，另有 34 个测试文件、4304 行跟着删。这些代码本来就不会打进网页，删了不会更快，好处是以后找东西、改东西少绕路。

删的时候要一起改的：`top20Subscriptions.test.tsx` 和 `P3Components.test.tsx` 还测着在用的东西，只去掉旧的那几条；`surface-allowlist.json` 去掉对应的名字；两个旧 store（都不存数据）去掉后，文档里的 store 数要跟着改。

## 旧的悬浮播放器

深色时期飘在页面上的小播放器。现在是底部播放条。

- `src/components/player/DarkCinemaFloatingCard.tsx`（114 行）
- `src/components/player/FloatingPlayer.tsx`（184 行）
- `src/components/player/floating/FloatingAmbientGlow.tsx`（259 行）
- `src/components/player/floating/FloatingCompactControlsState.tsx`（426 行）
- `src/components/player/floating/FloatingControls.tsx`（538 行）
- `src/components/player/floating/FloatingDebugHUD.tsx`（399 行）
- `src/components/player/floating/FloatingDockState.tsx`（272 行）
- `src/components/player/floating/FloatingExpandedState.tsx`（296 行）
- `src/components/player/floating/FloatingMiniState.tsx`（168 行）
- `src/components/player/floating/FloatingOneLineLyricPreview.tsx`（50 行）
- `src/components/player/floating/FloatingPillState.tsx`（227 行）
- `src/components/player/floating/FloatingProgressScrubber.tsx`（329 行）
- `src/components/player/floating/FloatingSpectrumGlow.tsx`（316 行）
- `src/components/player/floating/FloatingWaveformGlow.tsx`（444 行）
- `src/components/player/floating/LiquidGlassFilter.tsx`（236 行）
- `src/components/player/floating/floatingPosition.ts`（36 行）
- `src/components/player/floating/index.ts`（62 行）
- `src/components/player/floating/useFloatingDragPhysics.ts`（641 行）
- `src/hooks/useFloatingActive.ts`（58 行）
- `src/lib/audio/audioMotionSmoothing.ts`（19 行）
- `src/store/floatingDebugStore.ts`（45 行）

## 旧的立体歌单架

被现在的唱片架代替。`shelf3dItems.ts` 还在用，不在这里。

- `src/components/library/Shelf3D.module.css`（13 行）
- `src/components/library/Shelf3DStaticFallback.tsx`（93 行）
- `src/components/library/Shelf3DToolbar.tsx`（97 行）
- `src/components/library/Shelf3DTrackPanel.tsx`（200 行）
- `src/components/library/Shelf3DView.tsx`（1529 行）
- `src/components/library/shelf3dLayout.ts`（63 行）
- `src/components/library/shelf3dMotion.ts`（160 行）
- `src/components/library/shelf3dSleeves.ts`（324 行）

## 旧的底部播放条

被纸面的播放条和刻线进度代替。

- `src/components/player/NowPlayingHalo.tsx`（86 行）
- `src/components/shared/ABLoopProgressMarkers.tsx`（42 行）
- `src/components/shared/GlassProgressBar.tsx`（398 行）
- `src/components/shared/GlobalPlayerBar.tsx`（247 行）
- `src/components/shared/GlobalPlayerProgressBar.tsx`（138 行）
- `src/lib/playback/abLoopMarkers.ts`（53 行）

## 旧的玻璃按钮、弹窗和设置行

玻璃质感的通用零件。`Glass/VirtualList.tsx` 还在用，不在这里。

- `src/components/shared/Glass/EmptyState.tsx`（58 行）
- `src/components/shared/Glass/GlassCard.tsx`（76 行）
- `src/components/shared/Glass/GlassDrawer.tsx`（137 行）
- `src/components/shared/Glass/GlassInput.tsx`（51 行）
- `src/components/shared/Glass/GlassModal.tsx`（132 行）
- `src/components/shared/Glass/GlassPanel.tsx`（147 行）
- `src/components/shared/Glass/GlassSelect.tsx`（61 行）
- `src/components/shared/Glass/GlassToggle.tsx`（48 行）
- `src/components/shared/Glass/LoadingSkeleton.tsx`（32 行）
- `src/components/shared/Glass/index.ts`（10 行）
- `src/components/shared/GlassButton.tsx`（110 行）
- `src/components/shared/GlassSlider.tsx`（193 行）
- `src/components/ui/settings/ErrorBanner.tsx`（36 行）
- `src/components/ui/settings/SettingRow.tsx`（112 行）
- `src/components/ui/settings/SettingSection.tsx`（30 行）
- `src/components/ui/settings/SourceHealthSummary.tsx`（61 行）
- `src/components/ui/settings/StatusDot.tsx`（46 行）
- `src/components/ui/settings/index.ts`（10 行）
- `src/components/ui/settings/useCancellableTask.ts`（105 行）
- `src/lib/tokens.ts`（79 行）

## 旧面板和它们的开关

循环一段、音效、检查曲库、批量改信息都有了新的。

- `src/components/audio/HiResBadge.tsx`（246 行）
- `src/components/features-v7/ABLoopPanel.tsx`（214 行）
- `src/components/features-v7/ABLoopToggle.tsx`（43 行）
- `src/components/features-v7/AudioEffectsPanel.tsx`（507 行）
- `src/components/features-v7/AudioEnhancementToggle.tsx`（32 行）
- `src/components/features-v7/HealthCheckPanel.tsx`（267 行）
- `src/components/features-v7/ProfessionalToolsToggle.tsx`（27 行）
- `src/components/features-v7/VisualizationToggle.tsx`（26 行）
- `src/components/library/BatchMetadataEditor.tsx`（458 行）
- `src/components/widgets/ListeningJournalCard.tsx`（82 行）
- `src/store/healthCheckStore.ts`（164 行）

## 旧的背景和画面

没有接进现在的 14 种可视化。

- `src/components/audio/SpectrumAnalyzer.tsx`（148 行）
- `src/components/audio/WaveformVisualization.tsx`（158 行）
- `src/components/layout/AmbientFluidMeshBackground.tsx`（200 行）
- `src/components/layout/Background.tsx`（232 行）
- `src/components/visualization/AppleMusicVisualizer.tsx`（207 行）
- `src/components/visualization/effects/lyricLayout.ts`（409 行）
- `src/lib/audio/AudioBeatTracker.ts`（70 行）
- `src/lib/audio/AudioVisualizerManager.ts`（17 行）
- `src/lib/visualization/animationTypes.ts`（129 行）
- `src/lib/visualization/parameterMode.ts`（17 行）
- `src/workers/waveform.worker.ts`（160 行）

## 后面没人调用的代码

旧的导入、解析、恢复播放、DSD 后台程序等。`DSPProcessor`、`AudioGraphManager` 在 ADR 0003 里本来就定了「先标记，一个版本后删」，还没拍板。

- `src/context/AudioElementContext.tsx`（30 行）
- `src/hooks/useAudioMetadata.ts`（274 行）
- `src/hooks/useLiveStoreValue.ts`（19 行）
- `src/hooks/useLyricParser.ts`（115 行）
- `src/hooks/usePlugins.ts`（68 行）
- `src/lib/audio/AudioGraphManager.ts`（300 行）
- `src/lib/audio/DSPProcessor.ts`（452 行）
- `src/lib/audio/restorePlaybackSession.ts`（55 行）
- `src/lib/memory/resourceReclaimer.ts`（89 行）
- `src/services/WorkerPoolManager.ts`（72 行）
- `src/services/qishuiDecryptor.ts`（68 行）
- `src/services/songPurgeService.ts`（178 行）
- `src/store/selectors/queueSelectors.ts`（35 行）
- `src/types/legacy.ts`（3 行）
- `src/utils/dataIO.ts`（214 行）
- `src/utils/folderImport.ts`（243 行）
- `src/utils/localMusicImport.ts`（226 行）
- `src/utils/posterV2Workshop.ts`（222 行）
- `src/workers/dsd.worker.ts`（266 行）

## 先留着

音频指纹说过先不动；五个和桌面版、后台程序有关；一个是「大文件存本机」的试验，默认关着。

- `src/components/audio/AudioProcessingPanel.tsx`（188 行）
- `src/components/features-v7/DesktopLyricsToggle.tsx`（38 行）
- `src/components/interaction/SpeechSynthesisPanel.tsx`（101 行）
- `src/components/interaction/VisionProcessingPanel.tsx`（212 行）
- `src/lib/backendClient.ts`（154 行）
- `src/lib/storage/opfsAudioStore.ts`（283 行）
- `src/workers/fingerprint.worker.ts`（132 行）

## `public/` 里的旧文件

| 文件                                      |      大小 | 谁在用                                                                                                    | 建议                             |
| ----------------------------------------- | --------: | --------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `default-cover.ico`、`default-cover.icns` | 各 6.0 MB | 没有。网页不用；桌面版的图标是 `app-icon.ico`，只有归档的旧文档提过。其实是改了后缀的 PNG，当图标也不合格 | 可以删                           |
| `default-cover.png`                       |    6.0 MB | 在用：听歌记录里没有封面的歌、旧的歌词海报拿它垫底                                                        | 不能删，可以换成同一张图的小版本 |
| `api_checker.html`                        |     22 KB | 没有。旧的接口诊断页，知道地址就能打开，还会从外网加载脚本和字体                                          | 可以删                           |
| `noise.svg`                               |      1 KB | 没有                                                                                                      | 可以删                           |

桌面版打包时会把整个 `public/` 装进去，所以删掉两份旧图标，安装包也少约 12 MB。
