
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
