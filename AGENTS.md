# AGENTS.md: start here

Working notes for anyone (human or AI) continuing this project. Keep it current after each piece of work.

## Working with the owner (Victory Ukpong)
- Deliver complete replacement files, not patches.
- Say up front when more scoping or files are needed before writing code.
- Ask before building new features; answer questions without editing code.
- Phone use matters: design touch-first.
- Work through the apps one at a time (parallel agents ran into usage limits).
- Never create `.zip` files unless explicitly approved by the owner. Maintain all web and Android code directly in their repository folders for direct GitHub sync and GitHub Actions builds.
- Incoming `.zip` uploads (from Claude): always extract to a temporary folder first, scrutinize and compare every file against the workspace, intelligently apply only newer updates or needed information directly into their respective folders (never regress newer workspace/GitHub files), then delete the `.zip` file.

## Current state (2027-01-02, v3.6)
| Item | Status |
| --- | --- |
| Lip Sync Studio (`index.html`) | Built. `tests/main.test.cjs` passes |
| Audio Studio (`audio-studio.html`) | Built. `tests/audio.test.cjs` passes |
| Head Studio (`head-studio.html`) | Built, including matte export. `tests/head.test.cjs` passes |
| About/profile, full licences and standalone ads | Implemented in all three web apps; browser CI passed 2027-01-02 |
| Android suite (Animation Studio Forge) | M1–M9 implemented in `android/`; Gradle plugin versions unified in `android/build.gradle.kts` (awaiting GitHub CI build/test by ChatGPT — see `AGENT_HANDOVER.md` & `android/AGENTS.md` §5) |

The feature list agreed up to 2026-12-30 is done. Live browser speech recognition was dropped (Whisper on PC only). Stem splitting is a plain centre/side filter, not AI separation.

## Build and test
- `bun install` (uses `bun.lock`), then `python3 build.py`. It writes `index.html` (from `app-src/`), `audio-studio.html` (from `studio-src/`) and `head-studio.html` (from `head-studio-src/`). Never edit the generated files.
- Audio Studio reuses `detectSpeechRegions`, `timeStretch`, `resampleLinear` (core.js), `subtitles.js`, `tts.js` and `whisper.js`, so changes there affect both apps.
- Tests need Playwright with Chromium: `npm run test:apps`. They open the built HTML files, so build first.
- After code changes: `python3 tools/make_api_reference.py`.

## Lip Sync Studio: timeline editing (`blocks.js`)
- `sentence.timing` holds word and phone times; `placeCue()` rebuilds phrases and shapes from it. Word moves are written back into it so re-aligning keeps them.
- Moving one phrase of a multi-phrase line first splits the line into one line per phrase.
- Recorded audio is not moved when a phrase or word moves.
- Re-aligning a line rebuilds all shapes, so hand-edited shapes are lost (long-standing behaviour).

## Audio Studio design
- `dsp.js` effects and mixer; `formats.js` encoders and ZIP; `model.js` tracks, clips, history; `io.js` decoding, FFmpeg worker, project file; `timeline.js` canvas and gestures; `spectro.js`; `tools.js` track tools; `voicelab.js` dials and speech; `ui.js` the rest.
- Source audio is immutable; clips point into it. Effects create a new source, so undo is a JSON snapshot.
- `mixdown()` must keep matching the Web Audio playback graph (pan law, fades).
- Project file `.lsaudio`: `LSAS`, header length, JSON, 16-bit PCM. `loops` is optional; `history` and `future` appear only in the autosave.
- Project files are input from outside: `cleanProject()` must whitelist any new field.

## Head Studio design
- `matte.js` is pure pixel maths; the matte is made from the alpha of the same frame the colour pass draws, so the two line up.
- Order: hard edge, choke (positive shrinks), feather, invert.
- Background removal floods in from the sheet border, so white details inside a head survive.
- `loadProjectData()` must whitelist any new field.
- "All characters" draws every character at the same centre position (no per-character placement yet).

## Bridge file (`*.lsbridge.json`)
`{format:"lipsync-bridge", version:1, from, name, cues:[{id, character, text, start, end}], audio:{mime:"audio/wav", data:base64}}`
The main app matches lines by `id`. Same character and text: shapes are stretched with the line. Otherwise aligned afresh. Missing ids are removed. Raise `version` for incompatible changes.

## Third-party parts
- CMU Pronouncing Dictionary (BSD), in the main app and Audio Studio.
- Whisper models (MIT) and `@xenova/transformers` 2.17.2 (Apache-2.0), downloaded on use, not bundled.
- MP3 encoder `@breezystack/lamejs` 1.2.7, **LGPL-3.0**, embedded unmodified in its own script block. Review the licence terms before distributing.
- FFmpeg core 0.12.10 (**GPL-2.0-or-later**), downloaded from jsDelivr only when needed, not bundled.
- Lucide icons (ISC), Inter and JetBrains Mono (SIL OFL).

## Speech to text (`app-src/whisper.js`, shared)
- Desktop only (`sttSupported()`); the owner wants it hidden on Android.
- transformers.js 2.17.2 with a custom cache: a user folder (File System Access) or IndexedDB. The Cache API is not used because it fails on `file://`.
- Multilingual models must be given a language.
- Tested with `whisper-tiny` only; `tiny.en` and `base.en` were not run. The folder picker was simulated.
- Runs on the main thread; moving it to a worker is worthwhile.

## Known limits
- Everything is held in memory; long multitrack sessions may be too much for a phone.
- Audio effects and large matte exports run on the main thread and freeze the screen while working.
- No live effects or automation, no crossfade tool, no per-clip pan.
- The converter needs internet, as does the first speech to text run.
- Audio autosave skips projects over about 150 MB.

## Not verified
Real microphones, phones and touch hardware; Firefox and Safari; loading the converter from the real CDN; how effects and voices sound to a human ear (checked numerically); real Windows/Android voices; artist-drawn head sheets; transparency inside WebM video; whether Papagayo-NG opens the app's `.pgo` files.

## Later: Android suite (Animation Studio Forge — M1–M9 implemented in `android/`)
- Status: All 8 Gradle modules (`:core-contracts`, `:io-formats`, `:engine-rig-core`, `:engine-stage-gl`, `:feature:canvas`, `:audio`, `:ai-kit`, `:app`) are maintained directly in `android/` (with `org.jetbrains.kotlin.jvm` version `2.0.21` unified in `android/build.gradle.kts`).
- Handover to ChatGPT: follow `AGENT_HANDOVER.md` (top section), `android/AGENTS.md` Section 5, and `docs/BRIEF_ANDROID.md` to run `.github/workflows/android-apk.yml` (**Build Android APK**), troubleshoot until `gradle test --no-daemon` and `gradle :app:assembleDebug --no-daemon` pass, and then add the deferred M1–M9 unit tests.
- Rules: flat 2D only (zero extrusion), GLSL ES 2.0 subset only, `BudgetProfile` defaults, single GL context, permissive MIT/BSD/Apache-2.0 deps only (never GPL), `minSdk = 26`, `targetSdk = 36`, `compileSdk = 36`.
- Web CI: `.github/workflows/web-apps.yml` manages the three web apps (`bun install` / `python3 build.py` / `bun run test:apps`); keep them untouched while working on Android.
