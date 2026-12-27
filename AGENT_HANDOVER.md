# Agent Handover — Lip Sync Studio v2.2

This document captures the non-negotiable architectural invariants, browser constraints, and extension recipes for future maintenance of `index.html`.

---

## 1. Architectural Invariants
1. **Strictly Contiguous Floating-Point Viseme Segments**: Every character's `visemes` array must continuously cover `[0, STATE.duration]` with zero gaps and zero overlaps. Always call `normalizeCharacterVisemes(char)` (`@BM-01`) after any load, import, delete, or programmatic alignment edit.
2. **Export-Only AI Blending Flag**: `STATE.aiBlendOnExport` MUST only alter `exportMohoOrRhubarb()` (`@BM-07`). It must never modify live timeline canvas rendering (`@BM-06`), stage playback (`@BM-05`), `.pgo` loading/saving (`@BM-10` / `@BM-07`), or audio re-processing (`@BM-10`).
3. **Hierarchical `.pgo` Preservation**: `parseHybridPgo()` (`@BM-10`) must preserve full `Sentences → Phrases → Words → Visemes` structure for both hybrid files (with `// @NON_SPEECH_FOOTER`) and legacy Papagayo v1 text files.
4. **Zero-Duplication Audio Re-Processing**: `realignActiveAudio()` (`@BM-10`) must reuse `AUDIO_ENGINE.detectSpeechRegions()` (`@BM-02`), `alignSentencesToTimeline()` (`@BM-03`), and `fitTimelineToView()` (`@BM-06`). Never duplicate alignment math in UI handlers.
5. **Dual-Renderer Guarantee**: PNG assets (sample pack via WebWorker scan or user folder) are always backed by `drawProceduralMouth()` and `drawProceduralHead()` (`@BM-04`) so the studio stays fully usable offline or with incomplete PNG folders.
6. **Accessible Multi-Channel Viseme Encoding**: Every viseme block on the timeline pairs color with one of 10 explicit hatch/mask patterns plus its text code (`rest`, `AI`, `E`, `O`, `U`, `WQ`, `FV`, `L`, `MBP`, `etc`). Never convey visemes by color alone.
7. **Zero Blocking Native Dialogs**: Use the in-app modal (`#reprocessModal`), popover (`#visemePopover`), and toast stack (`#toastStack`) instead of `window.alert`, `window.confirm`, or `window.open`.

---

## 2. Known Browser Constraints
- **File System Access API (`showDirectoryPicker`)**: Supported in Chromium desktop browsers over HTTPS/localhost; Safari/Firefox and sandboxed iframes fall back automatically to `<input type="file" webkitdirectory>`.
- **MP4 `MediaRecorder` Muxing**: Codec support varies across browsers; `exportBakedVideo()` (`@BM-08`) probes `video/mp4;codecs=avc1,mp4a.40.2` first and transparently falls back to WebM (`VP9/VP8 + Opus`) when MP4 recording is unsupported.
- **Transformers.js & CMU Dictionary CDNs**: Dynamic imports / fetches require network access and permissive CORS. When offline or blocked, alignment automatically falls back to `BUILTIN_LEXICON` + `g2pToVisemeIds()` + RMS speech-region detection.
- **Single-File `file://` Opening**: When opened directly from disk without a local HTTP server, `fetch("./assets/sample-mouths/...")` is blocked by browser CORS policy; the engine automatically falls back to `drawProceduralMouth()` until the user either picks a PNG folder or embeds the PNGs as Base64 data URIs.

---

## 3. Sample PNG Assets & Future Base64 Embedding
- Sample transparent RGBA Papagayo assets live in `public/assets/sample-mouths/` (`AI.png`, `E.png`, `O.png`, `U.png`, `WQ.png`, `FV.png`, `L.png`, `MBP.png`, `etc.png`, `rest.png`, `head_alex.png`, `blink_alex.png`, `head_maya.png`, `blink_maya.png`, `manifest.json`).
- They are generated with zero external dependencies by `generate_sample_mouths.py`:
  ```bash
  python3 generate_sample_mouths.py
  ```
- **Recipe — Embedding Sample PNGs as Base64 into `index.html`**:
  1. Encode each PNG as `data:image/png;base64,...` inside a frozen `EMBEDDED_SAMPLE_ASSETS` object in `@BM-04`.
  2. In `scanAndLoadSampleAssets()`, convert each data URI (or decode its Base64 payload to `ArrayBuffer`) and feed it into the same `createScannerWorker()` pipeline.
  3. Keep `loadFolderAssetsFromFiles()` unchanged so users can still override embedded defaults with any local folder.

---

## 4. Extension Recipes
### Adding a New `.pgo` Format Version
1. Inspect the version header line in `parseHybridPgo()` (`@BM-10`) and branch on the schema string inside `// @NON_SPEECH_FOOTER`.
2. Map any newly introduced fields into `STATE` with safe defaults in `@BM-01`.
3. Increment `STATE.version` and update `serializeHybridPgo()` (`@BM-07`) so round-trips remain lossless.

### Improving Export-Only AI Viseme Blending
1. Edit `computeBlendedFrameSeries()` in `@BM-07`.
2. Replace the raised-cosine kernel with an asymmetric co-articulation kernel (e.g. anticipatory rounding for `O`/`U`/`WQ` and sharper attack for `MBP`/`FV`).
3. Expose any new tuning slider inside `#panel-export` and bind it in `wireEvents()` (`@BM-09`), keeping it completely decoupled from `@BM-05` and `@BM-06`.

### Upgrading IndexedDB Lexicon Schema
1. Bump `LEXICON_DB.DB_VERSION` in `@BM-03`.
2. Add additive object stores inside `onupgradeneeded` without dropping `dict_blobs`.
