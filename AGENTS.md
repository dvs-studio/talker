# AGENTS.md: start here

Working notes for anyone (human or AI) continuing this project. Keep it current after each piece of work.

## Working with the owner (Victory Ukpong)
- Deliver complete replacement files, not patches.
- Say up front when more scoping or files are needed before writing code.
- Phone use matters: design touch-first.

## Current state (2026-12-29, v3.3)
| Item | Status |
| --- | --- |
| Lip Sync Studio (`index.html`) | Built. Feature test passed in headless Chromium |
| Audio Studio (`audio-studio.html`) | **First version built.** Editing, effects, all export formats, project save, autosave and recording (simulated microphone) tested in headless Chromium |
| Handoff between the two | Built and round-trip tested |
| Phrase/word/viseme drag, scale, rearrange (main app) | **Next candidate** |
| Head Studio (`head-studio.html`) | **Phase two built.** Icons, per-character finishing, PNG sequence `.zip` export, single PNG, WebM video |
| Android suite | Discussed only |

## Build and test
- `npm install`, then `python3 build.py`. It writes `index.html` (from `app-src/`), `audio-studio.html` (from `studio-src/`), and `head-studio.html` (from `head-studio-src/`). Do not edit the generated files.
- Audio Studio reuses `detectSpeechRegions`, `timeStretch`, `resampleLinear` and `subtitles.js` from `app-src/`, so changes there affect both apps.
- The browser test scripts are not part of this package. Adding them to the repo is worthwhile.
- Anchors: `@BM-nn` (main), `@AS-nn` (studio).

## Audio Studio design
- `dsp.js` pure effects and mixer; `formats.js` WAV/AIFF/FLAC/MP3; `model.js` tracks, clips, history; `io.js` decoding, FFmpeg worker, project file, autosave; `timeline.js` canvas and gestures; `ui.js` everything else.
- Source audio is immutable; clips point into it. Effects create a new source, so undo is a JSON snapshot.
- `mixdown()` must keep matching the Web Audio playback graph (pan law, fades).
- Project file `.lsaudio`: `LSAS`, header length, JSON, 16-bit PCM.

## Bridge file (`*.lsbridge.json`)
`{format:"lipsync-bridge", version:1, from, name, cues:[{id, character, text, start, end}], audio:{mime:"audio/wav", data:base64}}`
The main app matches lines by `id`. Same character and text: shapes are stretched with the line. Otherwise aligned afresh. Missing ids are removed. Raise `version` for incompatible changes.

## Third-party parts
- Whisper models (MIT) and `@xenova/transformers` 2.17.2 (Apache-2.0), downloaded on use, not bundled.
- MP3 encoder `@breezystack/lamejs` 1.2.7, **LGPL-3.0**, embedded unmodified in its own script block. Review the licence terms before distributing.
- FFmpeg core 0.12.10 (**GPL-2.0-or-later**), downloaded from jsDelivr only when needed, not bundled.

## Speech to text (`app-src/whisper.js`, @BM-20, shared)
- Desktop only (`sttSupported()`); the owner wants it hidden on Android.
- transformers.js 2.17.2 with a custom cache: a user folder (File System Access) or IndexedDB. The Cache API is not used because it fails on `file://`.
- Multilingual models must be given a language; guessing produced wrong text in testing.
- Tested with real `whisper-tiny` (multilingual) from the npm package `sts-whisper-tiny` and a synthetic voice, folder and browser modes, offline after first run. `tiny.en` and `base.en` were **not** run.
- The folder picker was simulated in tests. Picking a real folder from a `file://` page is unverified.
- Runs on the main thread; moving it to a worker is worthwhile.

## Owner's feature list
Done: selection fade, loop handle (grace timer), folder or browser Whisper on PC.
Not chosen yet: saved loop presets, voice-changer test window with dials, track merge, zip export of padded layers, spectrogram, batch processing, auto-ducking, saved noise profiles, persistent undo, stem splitting (needs a free service or offline model), live browser speech recognition, timeline phrase/word dragging (main app).
Ask before building; the owner wants a go-ahead step for changes, and questions answered without editing code.

## Known limits
- Whole project is held in memory; long multitrack sessions may be too much for a phone. Effects run on the main thread and freeze the screen while working.
- No live effects or automation, no crossfade tool, no per-clip pan, no time-stretch by dragging.
- The converter needs internet; it was tested with a locally served copy. So does the first speech to text run.
- Autosave skips projects over about 150 MB.

## Not verified
Real microphones and phones, real touch hardware, Firefox, Safari, loading the converter from the real CDN, whether effects sound good to a human ear (they are checked numerically), real Windows/Android voices, and whether Papagayo-NG opens the app's `.pgo` files.

## The original zip (v2.5, as received 2026-12-27)
- `index.html`: 7,851 lines, 362,911 bytes, one module script, anchors @BM-01 to @BM-17.
- Docs: `AGENT_HANDOVER.md` started at section 5 (1 to 4 absent); `API_BOOKMARKS.md` started at later additions; `CONVERSATION_LOG.md`, `IMPLEMENTATION_PLANS_ARCHIVE.md` covered v2.2 to v2.5.
- `README.md` was the AI Studio template and asked for a `GEMINI_API_KEY` the app does not use.
- `package.json` listed React and other dependencies the app does not use; `src/` held empty stubs.
- `public/assets/sample-mouths/` held 14 PNGs and a manifest; they did not load when the HTML was opened as a file.
- Also: `generate_sample_mouths.py`, Vite/TypeScript config, `.aistudio/` plan and images.
- Main faults and how they were fixed: see `CHANGELOG.md`.

## Later: main app timeline editing
Drag, scale and rearrange phrases and words as well as shapes.

## Later: Head Studio
Turn sheets; keyframes for head movement ("9 DOF", exact set **not decided**); pose folders; mouth from exported `.dat` without blending; PNG sequence zip; transparent or coloured background; per-character look in a finishing step; usable on a phone. **Next candidate:** white-on-black alpha/luma matte export ("matte-choker") so rendered items export as a white mask on a black background for VFX background removal. (*"biker UI guide"* was a typo to discuss with the other agent AI.)

## Later: Android suite (separate codebase)
- Approach: a detailed spec in Markdown for AI Studio to build from, then review and fixing here. Web and Android develop separately and share a versioned spec for formats and new features.
- Early idea: wrap the web tools (WebView/Capacitor) with a shared folder and cache. A fuller native motion editor came later in discussion.
- Wanted: GIF/APNG/animated WebP layers with transparency; keyframes and easing; split, reverse, speed ramps; motion blur; chroma key; simple rigging; point tracking; camera frame; layer depth; parallax; loop and ping-pong; grass and foliage tools (moved here from Head Studio notes).
- Later tier: 3D camera, node compositing, true 3D depth.
- Open: should negative depth hide a layer (a separate visibility switch was suggested); parallax speed automatic or manual; is FLV required (WebM or PNG sequence suggested); publish to Play Store or private use; IbisPaint `.ipv` format not confirmed (sample file needed); meaning of the "unique placeholder system".
