# API Bookmarks — Lip Sync Studio v2.2

Complete index of every architectural region (`@BM-01` to `@BM-10`) inside `index.html`, including function signatures, data contracts, custom events, and IndexedDB schema.

---

## `@BM-01` — State, Constants, Master Viseme Model & Design Tokens
- **`MASTER_VISEMES`** — Frozen array of 10 Preston Blair / Papagayo superset visemes (`0: rest`, `1: AI`, `2: E`, `3: O`, `4: U`, `5: WQ`, `6: FV`, `7: L`, `8: MBP`, `9: etc`) with `moho`, `rhubarb`, `color`, `pattern`, continuous blending vectors (`open`, `round`, `wide`), and ARPAbet summary `phones`.
- **`ARPABET_TO_VISEME`** — Direct lookup table mapping all 39 CMU ARPAbet phonemes to Master Viseme IDs `0–9`.
- **`RHUBARB_TO_VISEME`** — Lookup table mapping Rhubarb shapes (`X, A, B, C, D, E, F, G, H`) to Master Viseme IDs `0–9`.
- **`BUILTIN_LEXICON`** — Built-in English phonetic dictionary for instant offline alignment.
- **`STATE`** — Single source of truth holding `version`, `projectName`, `audioName`, `fps`, `duration`, `playhead`, `playing`, `loop`, `snap`, `showGuides`, `renderMode`, `aiBlendOnExport` (default `false`), `blendWindowFrames`, `characters[]`, `sentences[]`, `waveformPeaks`, `sampleAssets`, `cmuLoadedCount`, `history[]`, `future[]`.
- **`normalizeCharacterVisemes(char)`** — Enforces strictly contiguous floating-point tiling over `[0, STATE.duration]` with zero gaps or overlaps.
- **`getVisemeAt(char, timeSec)`** — Binary search lookup returning `{ id, start, end, visemeId, intensity, word, index }`.
- **`pushHistory()` / `applySnapshot(jsonStr)`** — Undo/redo stack preserving loaded image caches across restores.

### Events
- `state:restored` — Dispatched after undo/redo snapshot restoration.

---

## `@BM-02` — Web Audio Engine, Synthetic Demo Audio & Waveform Analyzer
- **`AUDIO_ENGINE.ensureContext()`** — Lazily initializes and resumes `AudioContext` + master gain node.
- **`AUDIO_ENGINE.buildDemoSpeechBuffer(durationSec = 8.0)`** — Generates an audible harmonic speech-cadence buffer for the default two-character demo project.
- **`AUDIO_ENGINE.decodeFile(file)`** — Decodes local `.wav`/`.mp3`/`.ogg`/`.m4a` via `decodeAudioData`, updates `STATE.audioName` and `STATE.duration`, recomputes waveform peaks.
- **`AUDIO_ENGINE.computeWaveform(buffer, buckets = 1200)`** — Normalizes peak envelope into `Float32Array`.
- **`AUDIO_ENGINE.play(offsetSec, connectDestination)` / `pause()` / `stop()`** — Sample-accurate playback with optional `MediaStreamDestination` fan-out for video muxing.
- **`AUDIO_ENGINE.getCurrentTime()`** — Returns live playback clock respecting loop mode.
- **`AUDIO_ENGINE.detectSpeechRegions(buffer)`** — RMS energy envelope detector splitting audio into `[start, end]` speech regions.

### Events
- `audio:loaded` — `{ name, duration }`

---

## `@BM-03` — Hybrid Aligner, CMU Lexicon, IndexedDB v3 & G2P Engine
- **`LEXICON_DB`** — IndexedDB wrapper:
  - Database name: `lip_sync_studio_lexicon_v3`
  - Schema version: `3`
  - Object store: `dict_blobs` (`keyPath: "key"`)
  - Stored record: `{ key: "cmu_viseme_map_v1", blob: Blob(JSON), updatedAt: number }`
- **`LEXICON_DB.loadCached()`** — Reads pre-mapped word→viseme-ID map blob from IndexedDB v3.
- **`LEXICON_DB.fetchAndCacheCMU()`** — Lazy-fetches CMU Pronouncing Dictionary from jsDelivr CDN (unpkg fallback), pre-maps ARPAbet to viseme IDs `0–9`, persists JSON blob in IndexedDB v3.
- **`LEXICON_DB.clear()`** — Evicts cached dictionary blob.
- **`arpabetToVisemeIds(arpabetStr)`** — Converts ARPAbet string to `number[]` of Master Viseme IDs.
- **`g2pToVisemeIds(word)`** — Rule-based English grapheme-to-phoneme fallback.
- **`wordToVisemeIds(word)`** — Priority chain: `CMU IndexedDB cache → BUILTIN_LEXICON → g2pToVisemeIds`.
- **`alignSentencesToTimeline(sentencesInput)`** — Builds hierarchical `Sentences → Phrases → Words → Visemes` with vowel duration weighting and strict contiguous tiling.
- **`alignWithWhisperOrFallback()`** — Lazy-imports `transformers@2.17.2` (`Xenova/whisper-tiny.en`) on demand; gracefully falls back to local RMS speech detection + CMU/G2P aligner if CDN or WebAssembly is unavailable.

### Events
- `alignment:complete` — Dispatched after timeline rebuild.

---

## `@BM-04` — Asset Loader, WebWorker PNG Scanner & Procedural Renderer
- **`createScannerWorker()`** — Spawns an inline `Blob` URL WebWorker that inspects PNG IHDR signatures, dimensions, alpha channel, and maps filenames (`AI`, `E`, `O`, `U`, `WQ`, `FV`, `L`, `MBP`, `etc`, `rest`, `head*`, `blink*`).
- **`scanAndLoadSampleAssets()`** — Fetches and scans the generated sample Papagayo pack under `./assets/sample-mouths/` via WebWorker.
- **`loadFolderAssetsFromFiles(fileList, targetCharId)`** — Scans user-selected folder PNG/WebP files via WebWorker and mounts them per character or globally.
- **`pickFolderForAssets(targetCharId)`** — Uses File System Access API (`showDirectoryPicker`) with `<input webkitdirectory>` fallback.
- **`drawProceduralMouth(ctx, visemeId, cx, cy, scale, intensity)`** — Mandatory zero-asset vector fallback implementing all 10 explicit mouth shapes.
- **`drawProceduralHead(ctx, char, size, isBlinking)`** — Fallback stylized head and blink overlay renderer.

### Events
- `assets:sample-ready` — `{ count }`

---

## `@BM-05` — Multi-Character Stage Compositor & Blink Scheduler
- **`updateBlinks(nowSec)`** — Per-character randomized natural blink interval scheduler.
- **`renderStageToContext(ctx, width, height, timeSec, nowSec)`** — Auto-arranges characters in a responsive grid with nameplates, active speaker highlights, base head, blink overlay, mouth PNG (or vector fallback), and optional alignment guides. Shared by both live viewport and offscreen video exporter.

---

## `@BM-06` — Touch-First Canvas Timeline, Gestures & Magnetic Editing
- **`timeToX(t)` / `xToTime(x)` / `snapTime(t)`** — Floating-point coordinate transforms with optional FPS frame snapping.
- **`drawVisemePattern(ctx, pattern, x, y, w, h)`** — Draws 10 distinct accessibility hatch/mask patterns (`dots`, `diag`, `horiz`, `circle`, `ring`, `cross`, `chevron`, `vert`, `bar`, `grid`) so visemes are never distinguished by color alone.
- **`renderTimeline()`** — Renders ruler, audio waveform peaks, phrases lane, words lane, per-character contiguous viseme tracks, left gutter, and playhead.
- **`hitTestTimeline(x, y)`** — Detects magnetic edge boundaries (`±9px`), segments, or ruler scrub areas.
- **`fitTimelineToView()`** — Fits full project duration cleanly into viewport width.
- Pointer gestures: tap-to-scrub, double-tap quick viseme popover, magnetic edge resize, 2-finger pinch-to-zoom, mouse wheel zoom/pan.

---

## `@BM-07` — Exporters (Moho, Rhubarb, Hybrid `.pgo`) & AI Blending Engine
- **`computeBlendedFrameSeries(char, fps, blendWindowFrames)`** — **Export-only** raised-cosine weighted interpolation computing dominant shape, secondary blend weights (`>= 8%`), smoothed intensity, and continuous `open/round/wide` feature vectors.
- **`exportMohoOrRhubarb(standard, suffix)`** — Outputs `Moho.dat`, `Moho.tsv`, `Rhubarb.dat`, or `Rhubarb.tsv` honoring `STATE.aiBlendOnExport`, collision deduplication, and 10-level intensity multipliers.
- **`serializeHybridPgo()`** — Emits standard Papagayo v1 text hierarchy followed by `// @NON_SPEECH_FOOTER` JSON metadata block.
- **`downloadBlob(blob, filename)`** — Triggers client-side file download with delayed Object URL cleanup.

---

## `@BM-08` — Baked Video Exporter (MediaRecorder + Audio Mux)
- **`exportBakedVideo()`** — Renders `renderStageToContext` into an offscreen canvas (`854×480`, `1280×720`, or `1920×1080`), muxes live Web Audio via `MediaStreamDestination`, records WebM (VP9/VP8 + Opus) or MP4 (when browser supports), updates progress bar, and downloads the resulting file.

---

## `@BM-09` — UI Controller, Accessibility, Keyboard & Undo/Redo
- Tabbed inspector (`Characters`, `Script`, `Visemes`, `Export`), segment quick-picker popover, inline confirmation modal (zero `window.alert`/`window.confirm`), toast notifications (`aria-live="polite"`), full keyboard shortcuts (`Space`, `K`, `J`, `L`, `←`, `→`, `Home`, `S`, `+`, `-`, `Ctrl/Cmd+Z`, `Ctrl/Cmd+Y`), and `prefers-reduced-motion` support.

---

## `@BM-10` — `.pgo` Loader, Hybrid Parser & Audio Re-Processor
- **`parseHybridPgo(rawText, filename)`** — Detects and parses either full `lip-sync-studio-hybrid-pgo` JSON footer (preserving exact floating-point segments, colors, offsets, and preferences) or pure Papagayo v1 text files (`lipsync version 1 → voices → phrases → words → keyframes`). Restores hierarchical `Sentences → Phrases → Words → Visemes` and normalizes contiguous segments.
- **`realignActiveAudio(keepScript)`** — Reuses `@BM-02` (`detectSpeechRegions`), `@BM-03` (`alignSentencesToTimeline`), and `@BM-06` (`fitTimelineToView`) with zero duplicated alignment code.
- **`loadDefaultDemoProject()`** — Bootstraps the two-character *Morning Broadcast* sample project.

### Events
- `pgo:loaded` — `{ hybrid: boolean, voices: number }`
