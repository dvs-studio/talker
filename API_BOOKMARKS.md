
---

## `@BM-03` Addition — Integrated ~2,000-Word Offline CMU Fallback
- **`CMU_OFFLINE_RAW` / `getOfflineCmuMap()`** — Compact 2,000-word pre-mapped English pronunciation string (`"word:visemeDigits,..."`) lazily decoded into a `Map<string, number[]>` on startup so alignment works accurately even when CDNs are unreachable.
- **`wordToVisemeIds(word)`** — Updated priority chain: `IndexedDB CMU cache → 2,000-word offline CMU map → BUILTIN_LEXICON → g2pToVisemeIds`.

---

## `@BM-06` Addition — Touch Timeline Overhaul & Waveform Overlays
- **`getTlMetrics()`** — Computes dynamic vertical geometry scaled by `STATE.timelineVZoom` (`0.65–2.2×`), including Overhead Character Band (`TL_OVERHEAD_H = 26`), Time Ruler (`TL_RULER_H = 22`), integrated Waveform+Overlay lane, and scrollable character viseme lanes.
- **Tool Modes (`STATE.timelineTool`)**: `"select"` (tap phrases/words/visemes to isolate & play range), `"edit"` (magnetic edge resize + drag-to-reorder viseme swapping + scale/swap actions), `"pan"` (1-finger H/V panning).
- **Overhead Character Headers** — Rendered directly above ruler numbers, auto-clamped horizontally over each character's active speech span, and underlined with `char.shirt` (outfit color).
- **H-Zoom & V-Zoom** — Independent sliders/buttons + axis-aware 2-finger pinch zoom (`pinchStartDX` / `pinchStartDY`).

---

## `@BM-11` — Local TTS Baker, Voice Modulator & Session Audio Store
- **`VOICE_PRESETS`** — `natural`, `baritone`, `alto`, `deep`, `helium`, `robot`, `radio`, `whisper`.
- **`encodeWavBlob(audioBuffer)`** — Encodes mono 16-bit PCM `audio/wav` Blob.
- **`SESSION_AUDIO.store(audioBuffer, sourceName, charId)` / `clear()` / `saveWav()`** — Manages browser-session temporary audio URL/Blob lifecycle; rejects non-WAV session formats and releases object URLs on clear/replace.
- **`applyVoiceModulatorToBuffer(sourceBuffer, modCfg)`** — `OfflineAudioContext` FX graph applying speed/playbackRate (`0.5×–2.0×`), formant/pitch biquad EQ filters, soft-clip radio drive, and LFO dubbing modulation.
- **`bakeLocalTtsFromScript()`** — Offline formant synthesizer baking aligned visemes into real PCM audio, applying the voice modulator, rescaling timing when `speed !== 1.0`, and storing in `SESSION_AUDIO`.
- **`previewWithWebSpeech()`** — Live `speechSynthesis` preview using configured rate/pitch.

---

## `@BM-12` — Specialized Blink Keyframe Engine (Type 1 & Type 2)
- **`normalizeBlinkToken(token, outCase)`** — Case-insensitive normalizer collapsing `blink`, `Blink`, `BLINK`, `closed`, `both` into the requested output casing.
- **`generateType1BlinkKeyframes(char, fps, cfg)`** — Unified single-track blink switch keyframe baker merging deterministic cadence and manual markers.
- **`generateType2BlinkKeyframes(char, fps, cfg)`** — Split `blinkL` + `blinkR` independent eyelid track generator with symmetric/asymmetric stagger (`staggerMs`) and wink support.
- **`exportBlinkType1(format)` / `exportBlinkType2(format)`** — Dedicated file handlers emitting `.dat` (`MOHOSwitch1`), `.tsv`, and `.json`.
- **`addManualBlink(kind)`** — Drops `"both"`, `"left"`, or `"right"` manual markers at playhead (rendered along ruler and previewed on stage via clipped half-eye blink rendering).

## v2.4 Additions
- **@BM-06 (Upgraded)** — Touch-First Unified Single-Layer Waveform Timeline: consolidates cast nameplates (overhead above ruler with outfit-color underline), subtle outfit-color hue overlays inside the waveform, phrases, words, and visemes onto a single vertically-zoomable layer; switches ruler/readouts cleanly between seconds (`s`) and frame numbers (`f`); plays selected phrase/word/viseme on double-tap and double-click in **both** Select and Edit modes (`Edit Shape` button opens `#visemePopover`).
- **@BM-13** — Control Script, Wizards & Word Breakdown: parses `{Character} [timer]` (case-insensitive `s=`/`e=`, `-` separator, auto seconds vs frame numbers) plus `<effect>` tags (`<laugh>`, `<sigh>`, `<gasp>`, `<chuckle>`, `<cough>`, `<pause>`, `<whisper>`, `<shout>`); includes Manual Script Builder Wizard, clean After Script reading view (hides formatting & effects), and Unrecognized Word Breakdown Wizard saving custom word→viseme mappings in `localStorage` (`lip_sync_custom_words_v1`).
- **@BM-14** — Intelligent Bake Splicer & Effect Synth: synthesizes `<effect>` tags procedurally during TTS baking, supports explicit TTS start-point insertion and custom dubbing audio clips on selected waveform regions, locks timeline editing during Bake Preview (`STATE.pendingBake`) while allowing full-track playback/scrubbing, intelligently speed-fits replacement audio into the slot, and applies raised-cosine crossfades on `Apply Bake` (or restores cleanly on `Discard`).
- **@BM-15** — Universal Subtitle Transposer: auto-detects, parses, transposes, and exports **SRT**, **WebVTT (`.vtt`)**, **ASS/SSA**, **LRC**, **SBV**, **MicroDVD (`.sub`)**, **TTML/XML**, **Plain Transcript (`.txt`)**, and **JSON Cue Lists**.


## v2.5 Bookmark Additions (System OS TTS & Effect Audio Layer)
- **@BM-16**: System OS TTS engine (Android / Windows via `window.speechSynthesis`, default `"os"`), per-character voice pickers (`lip_sync_os_voices_v1` + `.pgo` footer), optional `Pre-format text for OS speech`, serialized playback tracker (`onboundary` + timer fallback), and crash-safe activity-isolated capture (`getDisplayMedia` / `getUserMedia` + `MediaRecorder`, `try/finally` stream teardown, `visibilitychange` guard).
- **@BM-17**: `autoRespaceCapturedBuffer()` silence gap re-spacing from case-insensitive `[s=..-E=..]` / frame timers, `buildTemporaryEffectLayer()` (`Filler: Build Effects` button), `toggleEffectLayerVisibility()` (`Hide Effects` / `Show Effects` Eye toggle coupled to `isEditingLocked()`), `mixDownEffectLayer()` peak-limited session WAV mixdown, and synchronized `playEffectPreviewFrom()` playback.


---

# v3.0 anchor map (supersedes the notes above)

| Anchor | File in `app-src/` | Contents |
| --- | --- | --- |
| @BM-01 | core.js | viseme model, `STATE`, history, lock |
| @BM-02 | core.js | `AUDIO_ENGINE`, peaks, region detection, `timeStretch`, WAV |
| @BM-03 | speech.js | `estimateTiming`, `placeCue`, `alignSentencesToTimeline`, `realignActiveAudio`, Whisper |
| @BM-04 / 05 | stage.js | procedural artwork, `renderStageToContext`, blinks |
| @BM-06 | timeline.js | `renderTimeline`, `hitTestTimeline`, `renderOverview` |
| @BM-07 / 08 | export.js | Moho/Rhubarb, `serializeHybridPgo`, video |
| @BM-09 | ui.js, gestures.js | layout, lists, wiring, keyboard, pointer gestures, boot |
| @BM-10 | export.js | `parseHybridPgo` |
| @BM-11 | voice.js | `renderScript`, `generateAllSpeech`, voice changer |
| @BM-12 | blink.js | blink keyframes, selection, tools |
| @BM-13 | script.js | control script, line builder |
| @BM-14 | voice.js | `startPreview`, `applyPendingBake`, `startBakePreview` |
| @BM-15 | subtitles.js | 9 subtitle formats |
| @BM-16 | osvoice.js | `syncToOsVoice`, `recordTakes`, `importTakeRecording`, `placeTakes` |
| @BM-17 | voice.js | temporary effects layer |
| @BM-18 | tts.js | `synthesizeLine`, `planUtterance`, `LEXICON` |
| @BM-19 | bridge.js | handoff file to and from Audio Studio |
| @BM-20 | whisper.js | speech to text (PC only), shared with Audio Studio |
| @BM-21 | blocks.js | move, resize and reorder phrases and words |

| Anchor | File in `studio-src/` | Contents |
| --- | --- | --- |
| @AS-01 | dsp.js | effects, noise reduction, mixer |
| @AS-02 | formats.js | WAV, AIFF, FLAC, MP3, ZIP writers |
| @AS-03 | model.js | project model, history, edit operations |
| @AS-04 | io.js | decoding, converter, project file, autosave |
| @AS-05 | timeline.js | drawing and gestures |
| @AS-06 | ui.js | transport, recording, actions, panels |
| @AS-07 | tools.js | merge, track ZIP, ducking, centre/side split, batch, loops, noise profiles |
| @AS-08 | voicelab.js | voice test window, text to speech |
| @AS-09 | spectro.js | spectrogram |

Head Studio has no anchors: `matte.js` (matte and background key maths) and `app.js`. Line numbers are in `API_REFERENCE.md`.
