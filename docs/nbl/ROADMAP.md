# MIMI Music Player Roadmap

This file tracks the current, evidence-based roadmap for MIMI Music Player. Older plans remain in `docs/nbl/plans/` and `docs/nbl/archive/`; this page should reflect the current state rather than historical assumptions.

## 2026-12-28 Canto Paper & Ink Redesign

Record: `docs/nbl/plans/2026-12-28-canto-paper-and-ink-redesign.md`; rules: `docs/nbl/DESIGN.md`.

- All 8 steps are done on local branch `feat/paper-redesign` (not pushed, no PR yet). Every mounted page and panel uses the paper look by day and by night; only the visualizer stays black.
- `npm run design:audit` reports 0 for mounted UI in every metric except the gradients inside exported lyric posters.
- Next round (motion, craft, small features): all 9 steps done (home / player / fullscreen lyrics / library travel, turntable, visualizer iris, playlist cover zoom, touch and keyboard feel, queue reordering, undo, lyric preview, tab icon, sleep countdown, new-record engraving, name-based patterns, empty-page drawings, day/night page turn, lyric picking, disc scrubbing, song menu, engraved achievements, listening rings, two paper posters); regression results and frame timings are in the plan: `docs/nbl/plans/2026-12-28-canto-motion-and-craft.md`.
- Third round (real sources, reports): all 7 steps done on the same branch, 2026-12-29 — account login verified against the platform and playlist import by account or share link; daily picks and smart mix built only from songs that were tested to play; 10-band equalizer that acts on its labelled frequencies; book-spine record shelf; cover map for the emotion matrix; page-turning listening report with long-picture export; full regression.
- Later rounds (2026-12-29 to 2026-12-30), all done on the same branch: record shelf as a stage, playlist page and mixtape, remaining pages and panels, then the visualizer as an optional add-on with a third less script on the home page, seven detail fixes, and a loudness drawing on the player page for songs without lyrics. Record: `docs/nbl/plans/2026-12-30-canto-visual-pack-and-speed.md`.
- Known limits: without a platform account most chart songs cannot be played, so a 10-song quick mix takes about 30–45 s to find enough (progress is shown); Kugou playlists import but most songs need a login to play.
- 44 retired components are kept unmounted and listed in `eslint-rules/surface-allowlist.json`; deleting them needs a separate decision.

---

## 2026-12-08 Canto Honesty & Restraint Redesign (PR-0 – PR-24)

Completed record: `docs/nbl/plans/2026-12-05-canto-honesty-and-restraint-redesign.md`; design system: `docs/nbl/DESIGN.md`.

- **Stage 1 Honesty (PR-1 #11, PR-2 #12)**: Removed hardcoded/fake recommendation calibration copy, random BPM writes, and demo play-count inflation; fixed local library `addedAt` hydration, offline cover placeholders, and IndexedDB error recovery without silent demo fallback.
- **Stage 2 Convergence (PR-3 #13, PR-4 #15, PR-5 #16)**: Deleted 6 dead/unreferenced panels, merged duplicate history/smart-mix/journal panels with legacy `panelAliases` mapping, and reorganized the navigation island with concise nouns and zero duplicate entries.
- **Stage 3 Design Foundation & Copy (PR-6 #14, PR-7 #17, PR-8 #18)**: Landed restrained `DESIGN.md` tokens (3 surface tiers, neutral white accent, 3 shadows, 5 type scales, 3 radii), base components (`Surface`, `Button`, `ListRow`, `Toast(kind)`), `scripts/design/audit-surface.mjs`, custom `eslint-rules/` surface lint gates, and site-wide copy cleanup (0 UI emojis, 0 pseudo-tech buzzwords).
- **Stage 4 Functional Completion (PR-9 #19, PR-10 #20, PR-11 #21, PR-12 #22, PR-13 #28, PR-14 #25, PR-15 #27, PR-16 #26)**: Fixed online search filtering/dedup/cancellation and unified search results; merged dual audio-source managers; converged 4 library panels into the 5-tab Library Hub with batch import summaries & duplicate detection; implemented real Web Worker BPM detection (`onset-autocorr-v1`); added local heuristic emotion coordinates with honest empty states; added daily recommendation cache invalidation, per-track reasons, and optional online candidate supplementation.
- **Stage 5 Panel Reskin (PR-17 #23, PR-18 #29, PR-19 #30, PR-20 #24)**: Reskinned 4 priority batches of panels (Search/Queue/Settings, LibraryHub/Sources/Account, Rec/Mix/Journal/Stats, VizSettings/EQ/FX/ProTools) and ratcheted `eslint-rules/surface-allowlist.json`.
- **Stage 6 Core Views (PR-21 #31, PR-22 #33, PR-23 #32)**: After user layout approval, refined Home View (`HomeView`, `MusicCardStack`), Player View (`Player3D`), and Fullscreen Lyrics (`FullscreenLyrics`) for clear surface hierarchy, restrained chrome, and explicit exit affordances; removed all 4 core files from `surface-allowlist.json`.
- **Quantified Design-Debt Delta (`npm run design:audit`, baseline `5e0b299` → `de7d356`)**:
  - `backdrop-blur`: 261 → 175 (-86 / -33%)
  - Gradients: 246 → 170 (-76 / -31%)
  - Hardcoded `shadow-[...]`: 290 → 199 (-91 / -31%)
  - Micro text `<11px`: 296 → 165 (-131 / -44%)
  - High-saturation utility colors: 803 → 516 (-287 / -36%)
  - UI emojis: 70 → 0 (-100%); pseudo-tech buzzwords: 31 → 0 (-100%)
  - `eslint-rules/surface-allowlist.json`: 144 → 112 files (-32)
- Remaining follow-up: Manual multi-device acceptance checklist (§5 of the redesign plan) on the target machine, plus incremental allowlist burn-down for secondary/legacy panels (`Shelf3DView`, `SharePanel`, audio converters).

---

## 2026-10-19 Air Gesture System Repair

Completed record: `docs/nbl/plans/2026-10-19-air-gesture-system-repair.md`; design: `docs/nbl/specs/2026-10-19-air-gesture-system-design.md`.

- Replaced the V7 single-file `GestureController` with a layered, testable system: pure recognition engine (One Euro filter, scale-normalized landmarks, posture/state machine), device layer (camera error taxonomy, local-first MediaPipe tracker, pointer+mouse bridge, action layer), persisted settings store, runtime store, session hook, and rebuilt HUD/cursor/action-feedback/settings UI.
- Fixed the P0/P1 defects: mirrored swipe direction, incomplete click/drag event sequence, skeleton toggle restarting the camera, unpinned CDN-only model/WASM loading, silent initialization failures, input-field shortcut hijacking, absolute pinch thresholds, per-frame layout churn, hand-lost drag hangs, mojibake/undiscoverable UI, dead gesture types/panels, no persistence, unsafe typing.
- Added local MediaPipe assets (`public/mediapipe` + `npm run sync:mediapipe`; 6 wasm files + 7.8 MB model), local-first with pinned CDN fallback and GPU→CPU delegate fallback; documented the Electron/offline path.
- Added six-way gesture vocabulary with posture disambiguation: index-point cursor, pinch click/drag/double-click, open-palm four-direction swipe (next/prev/volume), fist dwell play/pause; command bindings + sensitivity/smoothing/volume step/camera/display settings persisted under `mimi-gesture-settings-v1`.
- Found and fixed a real-browser P0 during CDP smoke: extracting `getUserMedia` as a bare function threw "Illegal invocation", so the camera could never start; added a `this`-binding regression test.
- Verification passed: `npx tsc --noEmit --incremental false --pretty false`, `npm run test -- --run` (198 files / 1205 tests), `npm run build` (28 static pages), dev HTTP 200 on `/` and `/data-manager`, and Chrome CDP smoke with fake camera: enable/persist, local model start, cursor, pinch click on injected DOM button, swipe-left→next_track, fist dwell→toggle_play, reload auto-restore, and full cleanup on disable; 0 JS exceptions.
- Remaining risks: real-camera/lighting/left-hand/USB-camera/Electron-permission manual acceptance still pending; recognition thresholds were calibrated on synthetic hands and may need field tuning via the settings HUD; synthetic events cannot support text selection/scroll/pointer-capture-dependent third-party draggers; generated MediaPipe assets are not committed by default (run the sync script before packaging).

---

## 2026-05-25 Search Voice Feedback Follow-up

Completed record: `docs/nbl/plans/2026-05-25-search-voice-feedback-follow-up.md`.

- Kept protected V7 Home View, Player View, and fullscreen lyrics behavior unchanged; no visual redesign was performed.
- Preserved existing `localStorage` / IndexedDB keys and persisted shapes; no new dependencies were added.
- Replaced Search Panel unsupported voice-search `alert()` behavior with visible in-panel feedback in the existing `aria-live` area.
- Added focused Search Panel regression coverage for browsers without `SpeechRecognition` / `webkitSpeechRecognition`.
- Verification passed in the required order: `npx eslint src --max-warnings=99999`, `npm run test -- --run` (95 files, 456 tests), `npx tsc --noEmit --incremental false --pretty false`, `node scripts/clean-port.js 3025` (terminated PID `283708`), `npm run build`, `npm run dev` (ready in 312 ms), HTTP smoke for `/` and `/data-manager`, route-level Chrome CDP smoke, and focused Search Panel voice-feedback CDP smoke.

Remaining risks: focused Search Panel smoke recorded one existing Next Image LCP warning from the Unsplash demo cover; microphone permission prompts were not manually exercised; broader panel-level smoke remains needed for Lyrics, Backup/Restore, Format Converter, DSD, Crossfade, Smart Mix, Listening Journal, and V8 visualization.

---

## 2026-05-25 Track Cutter Feedback Follow-up

Completed record: `docs/nbl/plans/2026-05-25-track-cutter-feedback-follow-up.md`.

- Kept the protected V7 Home View, Player View, and fullscreen lyrics behavior unchanged; no large visual redesign was performed.
- Preserved existing `localStorage` / IndexedDB keys and persisted shapes; no new dependencies were added.
- Replaced Track Cutter blocking `alert()` feedback for invalid CUE files with a visible in-panel error message.
- Added visible Track Cutter guidance when a ready task has 0 selected tracks, so the disabled cut action now explains what the user must do next.
- Added focused Track Cutter regression coverage for invalid CUE feedback and empty selected-track state.
- Reconfirmed `uiStore` / `PanelOrchestrator` panel registration coverage after the earlier `PANEL_NAMES` registry test, and formatted that test file to keep the global lint gate clean.
- Verification passed in the required order: `npx eslint src --max-warnings=99999`, `npm run test -- --run` (95 files, 456 tests), `npx tsc --noEmit --incremental false --pretty false`, `node scripts/clean-port.js 3025` (terminated PID `281968`), `npm run build`, `npm run dev` (ready in 394 ms), HTTP smoke for `/` and `/data-manager`, and system Chrome CDP smoke with 0 console errors/warnings and 0 JavaScript exceptions.

Remaining risks: Track Cutter still needs a deeper real cutting/source-resolution pass; native file-picker and audible playback were not manually exercised; broader panel-level smoke is still needed for Lyrics, Backup/Restore, Format Converter, DSD, Crossfade, Smart Mix, Listening Journal, and V8 visualization; `audioStore` and V8 effect typing remain incremental architecture/code-health tracks.

---

## 2026-05-25 Audio Source Runtime Stability Pass

Completed record: `docs/nbl/plans/2026-05-25-audio-source-runtime-stability.md`.

- Kept the project on the current V7 Home View, Player View, and fullscreen lyrics architecture; no large visual redesign was performed.
- Preserved existing `localStorage` / IndexedDB keys and persisted shapes; no new dependencies were added.
- Confirmed the missing-audio guard path now keeps unavailable songs out of `currentSong`, player state, and queue writes.
- Confirmed search, queue clicks, and history replay route through safe audio-store actions instead of writing playback state directly.
- Confirmed compact playback-history records resolve back to current library songs before replay, with unavailable sources reported instead of queued.
- Confirmed `AudioEngine` creates `AudioContext` lazily, reducing startup autoplay warnings and keeping graph initialization on the playback path.
- Confirmed page-visible text in `src/app/page.tsx`, `src/app/data-manager/page.tsx`, and `src/hooks/useMusicLibrarySync.ts` is readable when inspected as UTF-8.
- Repaired `GlassRadarWidget` visible emotion-matrix title, quadrant labels, and toast feedback, and added a focused regression test for the expanded radar copy.
- Added a visible Local Music Manager error state for unsupported/non-audio selections so file import failures no longer look like a no-op.
- Removed the local library directory-upload `@ts-expect-error` comments by narrowing the browser-only `webkitdirectory` / `directory` attributes behind a local typed helper.
- Repaired this active roadmap and changelog so current docs no longer expose corrupted historical route/changelog text as active guidance.
- Verification passed in the required order: `npx eslint src --max-warnings=99999`, `npm run test -- --run` (93 files, 452 tests), `npx tsc --noEmit --incremental false --pretty false`, `npm run build`, `npm run dev`, HTTP smoke for `/` and `/data-manager`, and Chrome CDP smoke.
- Chrome/CDP smoke loaded `/` and `/data-manager` with title `MIMI Music Player`, readable primary DOM markers, Next dev portal present only as the normal empty dev overlay, 0 console errors/warnings, and 0 JavaScript exceptions. The in-app Browser Node bridge returned `unsupported call` in this session, so system Chrome CDP was used without adding dependencies.
- A real local-file import smoke used an isolated Chrome profile and `scratch/Codex - Smoke.wav` to verify `/data-manager` writes one IndexedDB `VibeMusicDB/localMusic` record, refreshes home with `Smoke` / `Codex`, removes demo songs from the home text, and reports 0 console errors/warnings or JavaScript exceptions.

Remaining risks: native OS file-picker UI was not manually clicked because CDP set the file input directly; headless smoke did not click through actual playback gesture/audio output; `audioStore` remains a broad compatibility hub; V8 effect private state still contains legacy `any`/`eslint-disable` debt; Electron/backend/browser-only boundaries still need a focused pass; old archived docs may still contain mojibake but are no longer the active roadmap source.

---

## 2026-05-24 Runtime Stability And Listening DNA Follow-up

Completed record: `docs/nbl/plans/2026-05-24-runtime-stability-listening-dna-followup.md`.

- Reconfirmed the Windows dev-server path on port 3025: `clean-port` runs before startup, `.next` is cleaned before Next starts, and `/` plus `/data-manager` return 200 after first-request compilation.
- Verified an important runtime constraint: running `npm run clean` while `next dev` is alive deletes `.next/dev` manifests and causes subsequent requests to return 500. Correct order is stop old dev server, clean `.next`, then restart dev.
- Verified `scripts/clean-port.js` recovered the broken live server by finding and terminating the 3025 listener, after which a fresh `npm run dev` recreated `.next/dev` and both smoke routes returned 200.
- Fixed the Discover -> Listening DNA path by registering `dnaJournal` in `PanelOrchestrator` and adding a lazy-panel regression test.
- Reduced a low-risk `uiStore` panel boundary issue by centralizing panel defaults in `PANEL_NAMES` and closing fullscreen lyrics before opening fullscreen tool panels.
- Repaired visible Listening DNA copy and broken interpolation in `DNAJournal`, replacing corrupted text and misleading fake clipboard feedback with readable states and honest user feedback.
- Verification passed: `npx eslint src --max-warnings=99999`, `npm run test -- --run` (82 files, 415 tests), `npx tsc --noEmit --incremental false --pretty false`, and `npm run build`.

Remaining risks recorded at that time: browser-level console/exception smoke needed stronger automation, `audioStore`/`uiStore` remained broad hubs, and `professionalTools` naming required follow-up boundary review.

---

## 2026-05-24 Stability And Code Health Reality Update

Completed record: `docs/nbl/plans/2026-05-24-stability-code-health-store-coverage.md`.

- Windows dev startup on port 3025 was hardened in `scripts/clean-port.js`: System32 `netstat.exe` / `taskkill.exe` discovery, IPv6/wildcard/loopback port probing, and regression tests.
- Current source ESLint gate is clean: `npx eslint src --max-warnings=99999` exits with 0 errors.
- Store coverage expanded through grouped tests for processing, visualization/interaction, and business stores, including duplicate-quality behavior in `libraryManagerStore`.
- Poster workshop/share workflow copy was repaired where tests exposed corrupted strings; `SharePanel` now renders quick presets, quality checks, export labels, cover controls, and resolution labels as readable Chinese.
- Verification passed: `npm run test -- --run` (80 files, 412 tests), `npx tsc --noEmit --incremental false --pretty false`, and `npm run build`.
- Local smoke passed by HTTP on `http://127.0.0.1:3025/` and `http://127.0.0.1:3025/data-manager`; system Chrome headless/CDP loaded both routes with title `MIMI Music Player`, visible body text, 0 console errors, 0 JavaScript exceptions, and no visible Next error dialog.

Remaining architecture risks: `audioStore`/`uiStore` are still broad dependency hubs; V8 effect private state still needs typed boundaries; Electron/backend integration remains a follow-up boundary review.

---

## Current Priorities

### P0 - Runtime And Playback Integrity

- Keep the Windows validation order strict: `eslint -> vitest -> tsc -> build -> clean-port/dev -> HTTP smoke`. Do not run `next build` and bare `tsc` in parallel, and do not clean `.next` while a live dev server is serving requests.
- Continue hardening local import and refresh recovery: IndexedDB music should rehydrate into the playlist, demo songs should disappear once real music exists, and missing stored sources should produce clear user feedback without corrupting current playback or queue state.
- Keep all playback entry points on safe audio-store actions: home card, search, queue, history replay, batch play, Smart Mix, and recommendation playback.

### P1 - Functional Completeness And UX Clarity

- Cover core real-user paths with manual or automated smoke: home playback, library import/manage, search, queue, lyrics search/import/cover editor, backup/restore, format conversion, DSD, deeper track cutting/source rendering, crossfade, V8 visualization, stats, smart playlists, Smart Mix, Listening Journal, professional tools, and data manager.
- Add or improve empty, loading, unsupported-browser, and failure states where actions depend on browser APIs, local files, IndexedDB, Web Audio, FFmpeg, or workers.
- Make operation results visible: import complete, restore failure, missing audio source, unsupported conversion, empty queue/search results, and panel open failures should all have explicit feedback.

### P2 - Code Health And Architecture Boundaries

- Keep `npx eslint src --max-warnings=99999` at 0 errors without expanding ignores.
- Continue replacing broad `any`, legacy `LegacyAny`, `eslint-disable`, and `@ts-expect-error` in visualization, browser API, Electron, and jsmediatags seams with narrow types or local wrappers.
- Keep `audioStore` compatibility stable while gradually extracting selectors/coordinators around `playerStore`, `queueStore`, `recommendationStore`, and `eqStore`.
- Keep `uiStore` and `PanelOrchestrator` panel names aligned; fullscreen panels should remain mutually exclusive with fullscreen lyrics.
- Preserve all existing persisted keys and backup/restore fields unless a tested migration is explicitly introduced.

### P3 - Test And Documentation Quality

- Add focused tests for store state transitions, persisted structures, missing audio sources, import/restore failures, queue-empty behavior, search no-results, browser capability gaps, panel open failures, and V8 effect registration.
- Reduce noisy Vitest output only when the warning is not useful for real failure diagnosis.
- Keep active docs readable and evidence-based; archived docs can retain historical context, but active roadmap/changelog/plan index should not contain corrupted text.

## Long-Term Backlog

Items that are not scheduled in the current iteration but must stay tracked live in [docs/nbl/BACKLOG.md](BACKLOG.md). Each row carries a measurable trigger condition, a priority, an owner placeholder and links back to the plan section that introduced it. Review it in the first week of each quarter.

## Historical Baseline Summary

The original 2026-05-10 roadmap described five broad phases: infrastructure/process setup, store decoupling, P0 feature reality checks, P1 feature enhancement, and architecture/test/UX polish. Its raw lower section was damaged by encoding corruption, so the active guidance above replaces it while retaining the useful intent: stabilize runtime first, preserve user data formats, improve real user paths, and reduce code-health debt incrementally.

## 2026-10-20 Handwritten MV editorial refinement

Completed implementation: [plan and evidence](plans/2026-10-20-handwritten-mv-editorial-refinement.md). Composed lyric/sketch layouts, portrait text fitting, restrained paper/ink, clock-based camera/transitions, canonical snapshot identity and immersive overlay visibility are implemented. Full Vitest (193 files / 1120 tests), TypeScript/TSX lint, production build and standalone TypeScript pass. Browser evidence covers actual renderer frames and native media controls; real devices, Electron, audible output and native fullscreen remain unverified. Queue-end reconciliation is a separately observed audio boundary, outside this MV change.
