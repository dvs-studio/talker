# Lip Sync Studio — Conversation Log & Decision Archive

Chronological log of all user requests, clarifying Q&As, design choices, technical decisions, fixes, and verification milestones from **v2.2** through **v2.5**.

---

## Session 1 — v2.2 Foundation & Touch-Friendly Timeline Tooling

### User Request
Add a local text-to-speech audio baking engine, fix touch navigation for the timeline tool, add a selector tool to select word/sentence/visemes to play, add an Edit Mode toggle for manually adjusting/scaling/resizing/rearranging visemes, overlay phrases/words/visemes inside the waveform with overhead character names underlined by outfit color, add a pan toggle, horizontal and vertical zoom buttons with touch interactivity, an offline CMU fallback dictionary, and two types of blinking keyframe exports (Type 1 unified case-insensitive `blink` + Type 2 `blinkL` / `blinkR`).

### Clarifying Q&As
- **How should the local TTS engine bake playable audio files?**
  Browser session temporary WAV buffer (stored until cleared or saved on export, separate from format exports), plus voice changing/dubbing modulator with speed control.
- **How should rearranging and scaling visemes behave in Edit Mode?**
  Magnetic edge resize plus drag-to-reorder and span scaling.
- **Which export formats should Type 1 and Type 2 blink exports produce?**
  Moho `.dat`, TSV, and JSON keyframe files.
- **How large should the built-in offline CMU fallback dictionary be?**
  Integrated ~2,000-word CMU fallback dictionary + G2P grapheme-to-phoneme fallback.

### Key Deliverables
- Generated 14 transparent sample mouth/head/blink RGBA PNG assets + `manifest.json` using zero-dependency Python stdlib script (`generate_sample_mouths.py`).
- Fixed `AI.png` teeth and `head_alex.png` hair overlap artwork issues.
- Added touch-first timeline controls (`Select`, `Edit`, `Pan`), horizontal/vertical zoom sliders & pinch zoom, offline ~2,000-word CMU fallback + G2P, session WAV storage (`SESSION_AUDIO`), voice modulator, and Type 1/Type 2 blink keyframe generators & exporters.

---

## Session 2 — v2.3 Unified Single-Layer Architecture (Merged into v2.4)

### User Request
Consolidate cast character phrase, word, and viseme lanes into a **single unified waveform layer** with only the cast name overhead and a subtle outfit-color hue overlay on their waveform span; enable double-tap/double-click playback; add an `s | f` timeframe switch; add TTS start point & personal voice insertion; add a unified Main Dialogue control script (`{character} [s=..-E=..] <effect>`) + Manual Script Builder Wizard + clean After Script view; add manual waveform selection audio dubbing; and add universal subtitle import/export with intelligent transposition.

### Clarifying Q&As
- **With double-tap/double-click playing the selected item, how should the viseme picker open?**
  Play in **both** Select and Edit modes, plus add an explicit `Edit Shape` button and a **Word Breakdown Wizard** for unrecognized words.
- **Which subtitle formats should the specialized import/export algorithm support?**
  All common formats (SRT, WebVTT, ASS/SSA, LRC, SBV, MicroDVD `.sub`, TTML/XML, Plain TXT, JSON) with intelligent format detection and transposition.
- **How should custom `<effect>` tags like `<laugh>` or `<sigh>` be handled?**
  Synthesize procedural effects in TTS and hide them in the clean After Script reading view.
- **How should baking TTS or dubbing a selected waveform region merge with existing audio?**
  Use an intelligent Bake Preview system that temporarily locks timeline editing while letting users play/scrub the whole track, then overwrites the selected region with dual-edge raised-cosine crossfades and speed-fitting.

### Fixes & Completion
- Resolved a duplicate `@BM-11`/`@BM-12` code block in `/index.html`.
- Fixed a stale `m.charH` pan-handler reference (updated to `m.yWave + m.waveH - tlWrap.clientHeight`).
- Completed `@BM-14` (procedural `<effect>` synth + speed-fitted crossfade splicer + Bake Preview banner) and `@BM-15` (universal 9-format subtitle importer/exporter).
- Verified syntax (`node --check`), DOM IDs (zero missing/duplicate), `compile_applet`, and `lint_applet`.

---

## Session 3 — v2.5 System OS TTS (Android/Windows), Activity Isolation & Effect Audio Layer

### User Request
Use the operating system's built-in TTS engine (Android / Windows) with a toggle option between System OS and the editor's Built-in synthesizer. Also archive the conversation log together with all previous implementation plans in Markdown files.

### Clarifying Q&As
- **Default TTS engine when the studio opens?**
  **System OS (Android / Windows)** by default, with a segmented toggle to **Built-in**.
- **How should Android and Windows system voices be assigned to characters?**
  Separate voice picker (plus Rate, Pitch, and Test button) **per character**, persisted in `localStorage` (`lip_sync_os_voices_v1`) and `.pgo` hybrid footer metadata.
- **How should baking work when System OS TTS is selected (since browsers cannot silently export OS speech to WAV)?**
  User-triggered capture (Tab/System Audio or Microphone Loopback) with **strict activity isolation** so only OS speech/capture runs (pausing heavy 60fps canvas rendering and Web Audio graphs, locking editing, cleaning up all streams/timers on completion/cancel/error/`visibilitychange`) to prevent crashes on Android and low-memory devices.
- **How should `<effect>` tags behave when System OS TTS speaks a line?**
  - Hide `<effect>` tags from OS speech and rebuild them using the editor's built-in procedural effect synthesizer instead of relying on Windows/Android voices.
  - Add optional **Pre-format text for OS speech** checkbox (with read-only preview) to shape punctuation pauses before playback; unchecking ignores pre-formatting while keeping the **live timeline tracker** advancing across cue boundaries.
  - Immediately after pre-baking finishes, run **automatic re-spacing** to restore empty leading, between-cue, and trailing silence gaps from the control script timers before loading the pre-bake preview.
  - Add a **Filler: Build Effects** button that creates a separate temporary **Effect Audio Layer** holding `<effect>` clips placed at exact cue offsets.
  - While the temporary Effect Audio Layer is visible, timeline editing stays locked; add an **Eye toggle** (`Hide Effects` / `Show Effects`) that temporarily unlocks editing when hidden and restores the lock when shown.
  - Add a **Mix Down** button to combine speech + Effect Audio Layer into a single peak-limited session WAV and unlock editing.

### Technical Fixes & Verification (v2.5)
- Added `@BM-16` (System OS TTS engine, per-character voice pickers, optional pre-formatter, crash-safe isolated capture with `try/finally` teardown) and `@BM-17` (auto gap re-spacing, temporary Effect Audio Layer, Eye toggle, Mix Down, synchronized effect preview playback).
- Added `isEditingLocked()` central guard replacing raw `STATE.pendingBake.active` checks across timeline pointer handlers and editing helpers so hiding the Effects Eye cleanly unlocks editing.
- Throttled `mainLoop()` to ~4.5 Hz tracker-only redraw during `STATE.osIsolatedBusy`.
- Caught and fixed three `AUDIO_ENGINE.ensure()` calls to use the real `AUDIO_ENGINE.ensureContext()` method (including the existing dub clip loader from v2.4).
- Created `/CONVERSATION_LOG.md` and `/IMPLEMENTATION_PLANS_ARCHIVE.md`.
- Updated `/API_BOOKMARKS.md` and `/AGENT_HANDOVER.md`.
