# Lip Sync Studio — Implementation Plans Archive

Consolidated archive of all implementation plans from **v2.2** through **v2.5**.

---

## Plan 1 — v2.2: Touch-First Timeline, Local TTS Baker, Offline CMU Fallback & Dual Blink Export

### Goal
Transform Lip Sync Studio into a touch-friendly lip-sync editor with local audio baking, manual viseme adjustment, offline phonetic fallback, and dual blinking keyframe workflows.

### Planned Scope
1. **Touch-First Timeline UI**:
   - Tool switcher: `Select`, `Edit`, and `Pan`.
   - Horizontal and vertical zoom sliders with `+ / -` buttons and two-finger pinch-zoom support.
   - Overhead character name strip underlined by outfit color, auto-following phrase arrangement.
   - Phrases, words, and visemes overlaid directly inside the waveform region.
2. **Edit Mode Mechanics**:
   - Magnetic edge resizing with wide touch hitboxes (`11px`).
   - Drag-to-reorder and span scaling buttons for visemes.
3. **Local TTS Baker & Voice Modulator**:
   - Built-in offline formant synthesizer rendering PCM directly to Web Audio `AudioBuffer`.
   - Session-only temporary WAV storage (`SESSION_AUDIO`) with `Save WAV` and `Clear Session`.
   - Presets (Natural, Baritone, Alto, Deep Bass, Helium, Robot Dub, Broadcast Radio, Soft Whisper) plus Speed, Pitch Shift, Formant, Dub Mod Depth, and Radio Drive controls.
4. **Offline Phonetic Dictionary**:
   - Integrated ~2,000-word CMU fallback dictionary with G2P rules when IndexedDB/external dictionary is unavailable.
5. **Dual Blink Keyframe Export**:
   - **Type 1 (`blink`)**: Unified case-insensitive blink channel (`blink` / `Blink` / `BLINK`).
   - **Type 2 (`blinkL` + `blinkR`)**: Independent left/right eye channels with stagger timing.
   - Export formats: Moho `.dat`, TSV, and JSON.
6. **Sample Assets**:
   - Pure-Python generator producing transparent mouth, head, and blink PNG sprites under `/public/assets/sample-mouths/`.

### Outcome
Completed and verified.

---

## Plan 2 — v2.3 / v2.4: Single-Layer Unified Waveform, Control Script, Bake Preview Splicer & Universal Subtitles

### Goal
Simplify multi-character timelines into a single unified waveform layer, add structured script authoring and word breakdown wizards, support intelligent crossfaded dub baking, and enable 9-format subtitle import/export.

### Planned Scope
1. **Single-Layer Unified Waveform**:
   - All cast characters share one waveform lane.
   - Character identity shown via overhead nameplates and subtle outfit-color hue overlays (`hexToRgba`).
2. **Timeframe Switch & Double-Tap/Double-Click Playback**:
   - Global `s | f` toggle switching ruler, banners, and inputs between seconds and frame numbers.
   - Double-tap / double-click plays the selected phrase, word, or viseme in **both** Select and Edit modes.
   - Explicit `Edit Shape` button to open the viseme picker popover safely without interfering with playback gestures.
3. **Unified Main Dialogue Control Script + Wizards**:
   - Parser supporting `{character} [s=..-E=..] <effect>` with case-insensitive seconds or frame timers.
   - Manual Script Builder Wizard modal appending structured cues.
   - Clean **After Script** reading view hiding formatting tags and `<effect>` markup.
   - **Unrecognized Word Breakdown Wizard** persisting custom viseme breakdowns in `localStorage["lip_sync_custom_words_v1"]`.
4. **Procedural `<effect>` Synth & Intelligent Bake Preview (`@BM-14`)**:
   - Synthesizers for `<laugh>`, `<chuckle>`, `<sigh>`, `<gasp>`, `<cough>`, `<pause>`, `<whisper>`, `<shout>`.
   - Speed-fitted dual-edge raised-cosine crossfade splicer (`spliceBufferWithCrossfade`).
   - Staged **Bake Preview Banner** locking timeline editing until user plays/scrubs and selects `Apply Bake` or `Discard`.
   - Manual selected-region audio dubbing with custom audio file import.
5. **Universal Subtitle Transposer (`@BM-15`)**:
   - Auto-detection and bidirectional import/export across **SRT, WebVTT, ASS/SSA, LRC, SBV, MicroDVD `.sub`, TTML/XML, Plain TXT, and JSON**.

### Outcome
Completed and verified (`@BM-01` through `@BM-15`).

---

## Plan 3 — v2.5: System OS TTS (Android / Windows), Crash-Safe Activity Isolation & Temporary Effect Audio Layer

### Goal
Use Android/Windows built-in OS speech voices by default (with a clean toggle back to the editor's Built-in formant synthesizer), make OS speech capture crash-safe through strict activity isolation, restore empty silence gaps automatically after pre-baking, and separate `<effect>` tags onto a toggleable temporary Effect Audio Layer before mixing down.

### Approved Scope (Implemented)
1. **Default Engine & Toggle**:
   - `STATE.ttsEngine = "os"` (System OS default) with segmented toggle between **`System OS`** and **`Built-in`**.
   - Graceful inline messaging if `window.speechSynthesis` is missing or returns zero voices.
2. **Per-Character OS Voices (`@BM-16`)**:
   - Independent voice dropdown, Rate slider, Pitch slider, and `Test` button for each character.
   - `Refresh Voices` button for async Android Chrome loading (`voiceschanged` listener).
   - Persisted in `localStorage["lip_sync_os_voices_v1"]` and `.pgo` hybrid footer metadata.
3. **Crash-Safe Activity-Isolated Capture (`@BM-16`)**:
   - `#osCaptureModal` offering **Tab / System Audio** (`getDisplayMedia`, video tracks dropped immediately) and **Microphone Loopback** (`getUserMedia`), plus **Switch to Built-in**.
   - While `STATE.osIsolatedBusy === true`: pause Web Audio playback, throttle `mainLoop()` to ~4.5 Hz tracker-only redraw (skipping 60fps stage canvas renders), lock timeline editing, serialize utterances with `cancel()` guards and breath pauses, and guarantee full stream/recorder/timer teardown inside `try/finally` on finish, cancel, error, or `visibilitychange`.
4. **`<effect>` Handling & Optional Pre-Formatting**:
   - `<effect>` tags are stripped from OS speech so Android/Windows voices never read tag words aloud.
   - Optional **`Pre-format text for OS speech`** checkbox (default on) shapes natural clause pauses with a collapsible preview; unchecking speaks raw cleaned lines while keeping the **live timeline tracker** advancing across cues (`onboundary` + interval fallback).
5. **Auto Re-Spacing, Filler Button, Eye Toggle & Mix Down (`@BM-17`)**:
   - `autoRespaceCapturedBuffer()` restores exact leading, between-cue, and trailing silence gaps derived from script `[s=..-E=..]` / frame timers before loading into Bake Preview.
   - **`Filler: Build Effects`** synthesizes `<effect>` tags into a separate temporary **Effect Audio Layer** drawn as translucent lavender-amber overlay blocks + mini waveform ticks.
   - **Eye Toggle (`Hide Effects` / `Show Effects`)** temporarily unlocks editing (`isEditingLocked()` returns `false`) while hidden, and restores default lock when shown.
   - **`Mix Down`** blends speech + Effect Audio Layer with peak limiting into a single session WAV, pushes undo history, clears preview/effect state, and unlocks editing.
   - `Play Full Preview` plays both the speech preview and visible Effect Audio Layer simultaneously.
6. **Markdown Documentation Archives**:
   - Create `/CONVERSATION_LOG.md` and `/IMPLEMENTATION_PLANS_ARCHIVE.md`.
   - Append `@BM-16` and `@BM-17` notes to `/API_BOOKMARKS.md` and `/AGENT_HANDOVER.md`.

### Outcome
Implemented and queued for final verification (`node --check`, DOM ID audit, `compile_applet`, and `lint_applet`).


---

## v3.0 plan (implemented)
1. Offline formant engine with full CMU dictionary; audio and visemes share phoneme timings.
2. New shell: section rail, collapsible groups (state remembered), inspector, resizable and collapsible timeline with overview, focus mode, phone layout.
3. OS voices: measure-and-sync, per-line capture, import-and-split, preview before commit.
4. Source split into `app-src/` with `build.py` producing one file.

Speech check (automated recogniser, lower is better): new engine word error rate 0.54, eSpeak NG 0.75, on 8 sentences in 3 voice conditions. A rough guide, not a listening test.
