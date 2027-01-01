# Quick task: About tab, author card, licences and ads (completed 2027-01-02)

Do this in both the source files and the standalone HTML (rebuild with `python3 build.py`). Ask before deleting any file.

1. **About tab** in all three apps, showing a profile card for the developer "Victory Ukpong":
   - Picture: `Author.png` from the same folder as the page (name is not case sensitive; check `author.png` too). If it is missing or fails to load, show an embedded base64 profile icon, so the fallback is always present. Show it as a circle with no border line and no backdrop; a transparent PNG shows through the circle. Give the circle a soft shadow or glow that is drawn over the transparent areas. When the file appears, it replaces the fallback without a reload.
   - Text: fetch `author.txt` and put its contents into the card body. If not found, try `author` and then `.author`. If none is found, show the built-in fallback message for that app, in quotes, describing its purpose.
   - Licences: a short notice with a unified message, followed by the full licence text of every component, from `LICENSES.txt` or an embedded copy. Do not list the components.
2. **Ads** (standalone files only compulsory; source files default off):
   - Header toggle, default **off** in source. Standalone builds default **on** and hide the toggle, unless `ADS_COMPULSORY` is set to false in `build.py`.
   - Field for the ad URL.
   - Small dialogue slides in from the bottom right, above timelines and the viewport, and slides out after a set number of seconds. It must not block interaction.
3. Author files are duplicated in source and standalone: keep them in the project root and make the build copy them.
4. Known limits to report: browsers block fetching `author.txt` and `Author.png` from `file://` pages, so the card shows the fallback when opened offline. Dot-files are hidden only on Linux and macOS, not Windows, so do not rely on the dot for secrecy.

> Start with `AGENTS.md` (status and plan). This file holds contracts and history.

# v3.5 additions (current)
- New JS module `app-src/blocks.js` sits after `gestures` in `JS_ORDER`.
- `audio-studio.html` now embeds the dictionary (`cmuData`) and `tts.js`.
- `head-studio.html` is `matte.js` followed by `app.js`.
- Opened project files are untrusted: the main app's colours, `cleanProject()` (audio) and `loadProjectData()` (head) sanitise them.
- Tests and how to build: `AGENTS.md`.

# v3.0 Handover (older sections below are history)

## Layout of the project
- `index.html` is **generated** by `python3 build.py` from `app-src/`. Never hand-edit it.
- JS is concatenated in `JS_ORDER` (build.py) into one module script, so top-level names are shared.
- Dictionary (gzip + base64), artwork, fonts and icons are embedded. No runtime network except Whisper.

## Invariants (still apply)
- Session audio is never written to `.pgo` or `localStorage`.
- Blink Type 1 and Type 2 pipelines stay separate.
- Pinch preempts other gestures; Pan preempts editing; resize and reorder only in Edit mode.
- Overhead name underline uses `char.shirt`; one unified waveform layer.
- Double-tap / double-click plays the selection in Select and Edit.
- `isEditingLocked()` guards preview and OS capture; hiding the effects layer unlocks.
- Device voices are the default engine; the app falls back to Built-in when the system has none.
- AI blending is export-only.

## Changed contracts
- Effect tags now stay **inside** `sentence.text` (old `sentence.effects` is migrated on load).
- `sentence.timing = {text, dur, phones, words}` holds exact engine or measured timing; it is ignored once `text` changes. `placeCue()` scales it to `[start, end]`.
- History entries are `{json, buffer, peaks, session}`: undo restores audio too.
- Characters carry `voice: {preset, rate, pitch, formant}`.
- Removed: `BUILTIN_LEXICON`, 2,000-word `CMU_OFFLINE_RAW`, IndexedDB/CDN dictionary, OS pre-format checkbox, auto re-spacing pass (cues are now placed directly), PNG scanning worker.

## Not verified
- Capture and sync were tested with a mock device voice in headless Chromium, not with real Windows/Android voices.
- No testing on a physical phone, Firefox or Safari.
- Whisper transcription was not run (no access to the model host).

## Ideas for next
- A neural offline voice (much larger file) if natural speech matters.
- Store session audio in IndexedDB as an opt-in (changes the first invariant).

---

## 5. v2.3 Invariants & Extensions
- **Session-Only TTS Audio**: `SESSION_AUDIO` (`@BM-11`) keeps baked WAV Blobs strictly in memory/object URLs for the current browser session until cleared or explicitly downloaded via `saveWav()`. Never serialize raw WAV blobs into `.pgo` JSON footers or `localStorage`.
- **Two Separate Blink Pipelines**: Always keep Type 1 (`blink`, case-insensitive unified) and Type 2 (`blinkL` + `blinkR`, split eye tracks with stagger/winks) cleanly separated inside `@BM-12` so rig exports stay predictable.
- **Touch Gesture Precedence**: In `@BM-06`, 2-finger pinch always preempts single-pointer modes; `Pan` mode preempts scrubbing and editing; magnetic edge resizing and drag-to-reorder only activate when `STATE.timelineTool === "edit"`.
- **Outfit-Color Overhead Headers**: Overhead character labels above the ruler numbers must derive their underline stroke directly from `char.shirt` so stage outfits and timeline headers remain visually matched.

## v2.4 Handover Notes
- **Duplicate Block Cleanup**: Removed the duplicated `@BM-11`/`@BM-12` code block that previously sat before `wireEvents()`. All anchors `@BM-01` through `@BM-15` are unique.
- **Single-Layer Timeline Invariant**: All cast phrases, words, and visemes render on one unified waveform layer tinted by `char.shirt` hue; overhead chips display only the cast name with an outfit-color underline.
- **Double-Tap / Double-Click Contract**: Triggers immediate selection playback in both `select` and `edit` modes. Viseme shape editing opens via the explicit `Edit Shape` button (or the Visemes tab).
- **Bake Preview Lock**: While `STATE.pendingBake.active === true`, edge resizing, drag-reorder, swap, scale, split, delete, and shape editing are locked while full-track scrubbing and playback stay active.
- **Custom Word Persistence**: User breakdowns saved in the Word Breakdown Wizard persist under `localStorage["lip_sync_custom_words_v1"]` and take highest lookup priority before IndexedDB CMU, offline 2,000-word CMU fallback, built-in lexicon, and G2P.


## v2.5 Handover Update
- Default voice engine switched to **System OS (Android/Windows)** (`STATE.ttsEngine = "os"`) with segmented toggle to **Built-in** formant synthesizer.
- Per-character OS voice assignments (URI, rate, pitch) persist in `localStorage["lip_sync_os_voices_v1"]` and hybrid `.pgo` footer metadata.
- Heavy rendering pauses (`mainLoop` throttled to ~4.5 Hz tracker-only) during `STATE.osIsolatedBusy` for crash-safe capture on Android Chrome / low-memory devices.
- Central `isEditingLocked()` guard locks editing during OS capture or visible Bake Preview, and temporarily unlocks editing when the Effect Audio Layer Eye toggle hides effects.
- Fixed `AUDIO_ENGINE.ensure()` calls to use `AUDIO_ENGINE.ensureContext()`.
- Full history archives saved to `/CONVERSATION_LOG.md` and `/IMPLEMENTATION_PLANS_ARCHIVE.md`.

 
## Completion notes (2027-01-02)
- All three source apps show the developer profile card and expandable full third-party licence text in About.
- Optional author files remain at the project root: Author.png/author.png and author.txt/author/.author. Existing per-app fallback icon and quoted purpose text remain in place.
- build.py embeds LICENSES.txt in each standalone page and sets ADS_COMPULSORY (default True). Set it to False to expose the visible opt-in toggle in standalone builds. Source-mode apps remain off by default.
- Ads require a valid HTTP(S) URL, show in a non-interactive bottom-right slide-in and auto-hide after the configured interval. No ad appears until a URL is supplied.
- The build keeps optional author assets alongside generated pages. The current three standalone outputs are all at the repository root.
- file:// pages cannot fetch adjacent author text/photo files; the built-in author fallback is expected when those optional assets cannot load.
- All three browser suites passed in GitHub Actions run 53218561804 on 2027-01-02, including About/profile, embedded full licences, standalone ad defaults, existing interaction/export checks and desktop/phone layout checks. Physical device testing and non-Chromium browser coverage remain outstanding.
