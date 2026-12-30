# Code line reference: all three apps

Line numbers refer to the source files (not the built HTML), as of build 2026-12-30.
Rebuild with `python3 build.py`; after rebuilding, re-check line numbers with `grep -n`.

## 1. Lip Sync Studio (`index.html`, sources in `app-src/`)
Concatenated in `JS_ORDER` (build.py): core, tts, speech, stage, timeline, gestures, export, blink, script, subtitles, voice, osvoice, bridge, whisper, ui.

| Area | File:line | Function or item |
|---|---|---|
| Editing lock | app-src/core.js:70 | `isEditingLocked()` |
| Toasts | app-src/core.js:94 | `makeToast()` |
| Character model | app-src/core.js:104-126 | `newCharacter`, `ensureCharacterShape`, `normalizeCharacterVisemes` |
| Undo/redo | app-src/core.js:148-195 | `snapshotProject`, `pushHistory`, `restoreEntry`, `undoRedo` |
| Viseme at time | app-src/core.js:195 | `getVisemeAt()` |
| Waveform peaks | app-src/core.js:302 | `computePeaks()` |
| Speech regions | app-src/core.js:323 | `detectSpeechRegions()` |
| Time stretch and resample | app-src/core.js:351, 378 | `timeStretch()`, `resampleLinear()` |
| WAV encode | app-src/core.js:387 | `encodeWavBlob()` |
| Timing and cue placement | app-src/speech.js:44, 81 | `estimateTiming()`, `placeCue()` |
| Word to viseme | app-src/speech.js:33 | `visemesForWord()` |
| Transcript apply | app-src/speech.js:251 | `applyTranscript()` |
| Alignment and realign | app-src/speech.js:164, 209 | `alignSentencesToTimeline()`, `realignActiveAudio()` |
| Control script parse | app-src/script.js:31 | `parseControlScript()` |
| Timer parse (en/em dashes) | app-src/script.js:13 | `parseTimerValue()` |
| Speech-to-text (PC only) | app-src/whisper.js:14, 156 | `sttSupported()`, `mountSpeech()` |
| Playback and transport | app-src/ui.js:36-55 | `seek()`, `togglePlay()` |
| Main event wiring | app-src/ui.js:571 | `wireEvents()` |
| Autosave and restore | app-src/ui.js:428, 433 | `autosave()`, `restoreAutosave()` |
| Main loop | app-src/ui.js:909 | `mainLoop()` |
| Version constant | app-src/core.js | `APP_VERSION` (3.3) |

Bridge file `*.lsbridge.json`: `{format:"lipsync-bridge", version:1, cues, audio}`; matched by cue `id` (see `app-src/bridge.js`).

## 2. Audio Studio (`audio-studio.html`, sources in `studio-src/`)
Shared functions (`detectSpeechRegions`, `timeStretch`, `resampleLinear`) and `subtitles.js` come from the main app; `lamejs` is embedded.

| Area | File:line | Function or item |
|---|---|---|
| Biquad filter | studio-src/dsp.js:8 | `biquad()` |
| Normalize, gain, DC | studio-src/dsp.js:28, 31 | `fxNormalize()`, `fxDcRemove()` |
| EQ, dehum | studio-src/dsp.js:34, 37 | `fxEq()`, `fxDehum()` |
| Compressor, limiter, gate | studio-src/dsp.js:42, 56, 69 | `fxCompress()`, `fxLimit()`, `fxGate()` |
| FFT | studio-src/dsp.js:84 | `fft()` |
| Denoise | studio-src/dsp.js:110-163 | `noiseProfile()`, `autoNoiseProfile()`, `denoiseChannel()` |
| Pitch and time | studio-src/dsp.js:163 | `fxPitch()` |
| Effects (robot, tremolo, radio, echo, reverb) | studio-src/dsp.js:167-179 | `fxRobot()`, `fxTremolo()`, `fxRadio()`, `fxEcho()`, `fxReverb()` |
| Pan and fades | studio-src/dsp.js:197, 202 | `panMix()`, `fadeGain()` |
| Mixdown | studio-src/dsp.js:209 | `mixdown()` |
| WAV, AIFF, FLAC, MP3 encoders | studio-src/formats.js:5, 20, 58, 105 | `encodeWav()`, `encodeAiff()`, `encodeFlac()`, `encodeMp3()` |
| AIFF decode | studio-src/formats.js:32 | `decodeAiff()` |
| FFmpeg core URL (jsDelivr 0.12.10) | studio-src/io.js:4 | `FFMPEG_BASE` |
| FFmpeg worker | studio-src/io.js:29, 50 | `WORKER_SRC`, `workerCall()` |
| Project serialize (`.lsaudio`) | studio-src/io.js:70 | `serializeProject()` |
| State and history | studio-src/model.js:9-53 | `S`, `SOURCES`, `commit()`, `stepHistory()`, `pruneSources()` |
| Clip edit ops | studio-src/model.js:53-92 | `splitClip()`, `insertTime()`, `removeRange()`, `targetClips()` |
| Timeline draw and input | studio-src/timeline.js:19, 127 | `draw()`, `wireTimeline()` |
| Playback scheduling | studio-src/ui.js:43, 70, 84 | `scheduleMix()`, `scheduleLoop()`, `play()` |
| Playhead frame loop | studio-src/ui.js:103 | `frame()` |
| Selection fade | studio-src/ui.js:198 | `applySelectionFade()` |
| Actions table | studio-src/ui.js:209 | `ACTIONS` |
| Effects table | studio-src/ui.js:307, 323 | `FX`, `applyFx()` |
| Export | studio-src/ui.js:356, 366 | `renderMix()`, `exportAudio()` |
| Send to Lip Sync Studio | studio-src/ui.js:386 | `sendToMain()` |
| Loop handle | studio-src/ui.js:577-598 | `loopTargetAt()`, `loopOn()`, `wireLoopHandle()` |
| Event wiring | studio-src/ui.js:477 | `wire()` |

## 3. Head Studio (`head-studio.html`, sources in `head-studio-src/`)
Single file `app.js` in an IIFE; `build.py` injects `const LIB_SVG` before it.

| Area | File:line | Function or item |
|---|---|---|
| State | head-studio-src/app.js:16 | `S` (chars, selChar, selHead, fps, t, drag, nodder, mouthPng) |
| Head model | head-studio-src/app.js:70 | `newHead()` |
| Cell maths | head-studio-src/app.js:83, 92 | `cellRect()`, `cellIndexAt()` |
| Pose and keys | head-studio-src/app.js:105-133 | `poseAt()`, `currentPose()`, `upsertKey()`, `maxFrame()` |
| Lip and blink lookup | head-studio-src/app.js:141-153 | `lipShapeAt()`, `blinkAt()` |
| Lip file parse | head-studio-src/app.js:156 | `parseLips()` (Moho, Papagayo, Rhubarb) |
| Frame pick from sheet | head-studio-src/app.js:184 | `pickFrame()` |
| Warp | head-studio-src/app.js:203, 216 | `warpDraw()`, `triDraw()` |
| Mouth SVG source | head-studio-src/app.js:235, 245 | `libSrc()`, `mouthImg()` |
| Head paint (blink, mouth) | head-studio-src/app.js:255 | `paintHead()` |
| Drawing | head-studio-src/app.js:303-443 | `drawStage()`, `drawBall()`, `drawTimeline()`, `drawSheet()`, `drawCrop()` |
| Auto grid | head-studio-src/app.js:517 | `autoGrid()` |
| Inputs sync | head-studio-src/app.js:477 | `syncInputs()` |
| Event wiring | head-studio-src/app.js:552-898 | `bind()`, sheet, crop, ball, timeline, save and open |
| Animation loop | head-studio-src/app.js:898 | `frame()` |
| Test hook | head-studio-src/app.js (last line) | `window.HeadStudio` |
| Markup | head-studio-src/markup.py | `build(ic)` |
| Mouth library | head-studio-src/library/mouth-9dof.svg | groups `shape-rest`, `shape-AI`, `shape-E`, `shape-O`, `shape-U`, `shape-WQ`, `shape-FV`, `shape-L`, `shape-MBP`, `shape-etc` |

## Build
- `build.py` makes `index.html`, `audio-studio.html`, `head-studio.html`.
- Needs `node_modules` linked: `ln -sfn <modules> node_modules`, then `python3 build.py`, then remove `node_modules` and `.build-check*.mjs`.
