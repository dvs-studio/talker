# Studio suite: quick guide (v3.5)

Part 1 covers the lip-sync app, part 2 Audio Studio and part 3 Head Studio.

Open `index.html` in a current browser (tested in Chromium only). It opens with a two-character demo. Press play.

## Screen layout
| Area | What it does |
| --- | --- |
| Top bar | Project name, Open project, load Audio, Undo/Redo, shortcuts, focus mode, inspector, Save project |
| Sections | Cast, Script, Voice, Shapes, Export, Suite (left side; along the bottom on phones) |
| Stage | The animation preview |
| Inspector | The selected mouth shape, blinks and stage settings |
| Timeline | Transport, tools, overview strip and tracks |

Tap a group title to fold it; the app remembers. The button at the top of a panel folds or unfolds all groups. On phones, tap the current section again to close its sheet.

## Five-minute start
1. **Script**: type `{Alex} [s=0.2-E=3.0] <laugh> Good morning!` and press **Apply script**.
2. **Voice > Built-in > Generate all lines**.
3. Press play.
4. **Export**: pick mouth data or video.
5. **Save project** (top bar).

## Cast
- **Characters**: add, duplicate, remove. Tap one to make it active.
- **Appearance**: name, artwork (two illustrated sets or vector), colours. Skin and hair colours affect the vector artwork; the outfit colour also tints the timeline track.
- **Mouth placement and blinking**: size, position, preview blink interval.
- **Custom mouth artwork**: load a folder of `AI, E, O, U, WQ, FV, L, MBP, etc, rest` images (head and blink images optional). Folder picking may not work on some phones.

## Script
- **Dialogue script**: one cue per line. Times are seconds, or frames if the timeline switch says frames. **Line builder** writes a line for you. **Reload** rebuilds the text from the timeline.
- Tags: `<laugh> <chuckle> <sigh> <gasp> <cough> <pause> <whisper> <shout>`.
- **Lines**: edit character, times and words one line at a time; add a line at the playhead; re-align mouths.
- **Pronunciation**: fix a word by writing how it sounds, or by choosing its mouth shapes.
- **Clean reading copy**: the script without tags or timers.
- **Subtitles**: import or export SRT, VTT, ASS, LRC, SBV, SUB, TTML, TXT, JSON.
- **Transcribe audio (PC only)**: writes the script from the loaded audio. See *Speech to text* below.

## Voice
### Built-in (offline, robotic)
- Choose a voice, speed, pitch and head size per character.
- **Timing**: *Fit each line into its cue* keeps your timing where it can; long lines may run past. *Natural pace* moves later cues.
- **Insert or replace a section**: type words, then *Preview insert* (at a time) or *Preview over selection* (select a phrase or word first). You can use your own audio clip instead.

### Device voices (your system's voices)
1. **Measure and sync**: times the mouths to the voice and speaks it during playback. No audio is added.
2. **Record**: System audio (Chrome/Edge on Windows or ChromeOS; share "Entire screen" with system audio) or Microphone (quiet room, speakers).
3. **Import recording**: record a read-through with any app, then import. It is split at pauses, one piece per line.

Check the **Recorded takes**, then **Place takes on timeline**. Takes are lost if you reload before placing them and saving the WAV.

### Also here
- **Preview bar**: after inserting or placing takes, listen, then **Apply** or **Discard**. If the script has effect tags and the audio lacks them, **Build effects layer**, then **Mix down**.
- **Voice changer**: changes the whole current audio.
- **Session audio**: **Save WAV** or release it.

## Timeline
| Tool | Tap | Double-tap | Drag |
| --- | --- | --- | --- |
| Select (1) | select phrase, word or shape | play it | move the playhead |
| Edit (2) | select | play it | drag a shape, word or phrase (see below) |
| Pan (3) | | | scroll |

- Two fingers pinch to zoom: sideways for time, up and down for track height (not yet tried on a real touchscreen).
- Mouse: wheel scrolls, Ctrl+wheel zooms time, Alt+wheel changes track height.
- **Fit** shows the whole project. Tap the overview strip to jump.
- **Play selection**, **loop selection**, **Shape** (change the mouth), and **snap to frames** (magnet).
- Drag the top edge of the timeline to resize it.

### Moving phrases, words and shapes (Edit tool)
- **Shape**: drag an edge to resize it; drag it sideways to swap it.
- **Phrase or word**: drag the middle to move it, or an edge to stretch it. Mouth shapes move with it, and lines push apart instead of overlapping.
- **Reorder**: drag a phrase or word past its neighbour. Words cannot swap on lines that contain numbers.
- Moving one phrase of a longer line splits the line in two; **Undo** joins it again.
- Recorded audio does not move with the block. Re-aligning a line rebuilds its shapes.

## Shapes and inspector
- Pick a block, then tap one of the 10 shapes.
- **Intensity**, **Start/End**, **Split**, **Merge**, swap arrows, **Shorter/Longer**.
- **Blinks**: blink now, or mark Both/Left/Right at the playhead. Markers show on stage and go into blink exports.
- **Stage**: renderer, backdrop (including green screen), guides, name plates.

## Export
- **Mouth data**: Moho or Rhubarb, `.dat` or `.tsv`. Smooth blending affects exports only; leave it off for clean switching.
- **Video**: WebM (MP4 if the browser supports it). Renders in real time; keep the tab in front. Live device speech is not included.
- **Blink keyframes**: one `blink` track, or split `blinkL`/`blinkR`. Timing comes from these sliders plus your markers, not the random preview blinks.
- **Project**: save/open `.pgo`, save a copy of the app, reset the demo.

## Keyboard
Space or K play; arrows or J/L step a frame; Home to start; Ctrl+Z / Ctrl+Y undo/redo; S split; 1 2 3 tools; + and - zoom; F focus mode.

## What is kept
The browser autosaves script and timing, not audio. A `.pgo` file holds no audio either. Save the WAV separately.

---

# Part 2: Audio Studio (`audio-studio.html`)

## Start
Press the red button to record, or **Import** files. Each extra file gets its own track.

## Selection fades and loop handle
- **Clip > Fade selection**: set a length, then *Fade in*, *Fade out* or *In and out*. It works on the selected clip, or on the two ends of a selected range. To remove a fade, undo or set the clip's fade fields to 0.
- **Loop handle, mouse**: drag the loop button onto a clip, subtitle line or selected range.
- **Loop handle, touch**: double-tap the loop button, wait for the round handle, then drag it onto the target. It hides after a few seconds, or when you tap elsewhere. The delay is set under *Clip > Loop handle*.

## Timeline by touch
| Action | Result |
| --- | --- |
| Tap a clip | select it |
| Drag a selected clip | move it, also to another track |
| Drag its orange handles | trim |
| Drag empty space, or an unselected clip | scroll |
| Drag along the time ruler | select a range |
| Tap the ruler | move the playhead |
| Pinch sideways / up and down | zoom time / track height |
| Hold on a track | menu |

With a mouse, drag moves a clip straight away, right-click opens the menu and Ctrl+wheel zooms.

## Bottom bar
- **Split, Cut, Copy, Paste, Delete** act on the selected clip or range.
- **Close gap** removes that stretch from all tracks and pulls later audio and subtitles left.
- **Clip**: exact start, length, volume and fades; duplicate; split at pauses; join; keep range only; insert silence (all tracks); track volume and pan; recording options.
- **Clean**: noise reduction (select a stretch of pure noise and press *Learn noise* for the best result), gate, normalise, limiter, rumble and hiss filters, mains hum, equaliser, compressor.
- **Voice**: voice test window, text to speech, and quick effects (deep, chipmunk, robot, radio, echo, reverb, tremolo, reverse, pitch and speed).
- **Tools**: merge tracks, auto-ducking, centre/side split, batch processing.
- **Subtitles**: add lines, time them from the audio, edit them, import or export nine formats, or transcribe (PC only).
- **Export**: WAV, MP3, FLAC and AIFF work offline. M4A, OGG, Opus, AC3 and WMA download a converter (about 31 MB) first. The converter also opens files the browser cannot read.

**M** and **S** beside a track mute and solo it. Undo covers editing and effects.

## Voice test window
**Voice > Open the voice test window**. Select a clip or range first. Drag a dial up or right to raise it; double-tap to reset. **Original** and **Preview** play the first 15 seconds; nothing changes until **Apply to selection**. **Save** keeps your settings as a preset on this device.

## Text to speech
**Voice > Text to speech**: type, choose a voice, **Listen**, then **Add at playhead**. It uses the offline built-in voices (robotic).

## Track tools (Tools tab)
- **Merge**: the current track with the one below, or all audible tracks.
- **Auto-ducking**: select the music track first; it turns down while the other tracks have sound.
- **Centre and sides**: splits a stereo clip into two tracks. A simple filter, not AI separation.
- **Batch processing**: clean up many files at once and download a ZIP.

## Also new
- **Export > Export tracks**: one full-length file per track in a ZIP.
- **Clip > Saved loops**: keep a selection as a loop; it is stored in the project file.
- **Clean > Noise**: save a noise sample as a named profile and use it in other projects on this device.
- The wave button at the top switches between waveform and spectrogram.

## Working with Lip Sync Studio
1. Lip Sync Studio: **Suite > Send audio**.
2. Audio Studio: **Import** that file. Edit.
3. Audio Studio: **Export > Send to Lip Sync Studio**.
4. Lip Sync Studio: **Suite > Bring back**.

Moved lines keep their mouth shapes. Reworded or new lines get new shapes, and deleted lines are removed. Sound you move without moving its subtitle line will no longer match the mouths, so move both (**Close gap** and **Insert silence** do this for you). The audio returns as one mono track, so keep the Audio Studio project too.

## Saving
The session is autosaved in the browser (up to about 150 MB), with recent undo steps when they fit. **Save** writes a `.lsaudio` file; keep one for anything that matters.

## Keyboard
Space play; R record; S split; Delete; Ctrl+C / X / V / D; Ctrl+Z / Y; Ctrl+S; Home; + and -; Esc clears the selection.

---

# Part 3: Head Studio (`head-studio.html`)

1. **Heads** tab: add a character, add a head (choose its type), load the **Front sheet**, and a **Back sheet** if you have one.
2. If the yellow grid lines miss the gaps, press **Auto grid** or drag them. If the sheet has a solid background, turn on **Remove sheet background** (or **Use the corner colour**).
3. Drag the ball to pose the head; releasing writes a key at the playhead.
4. **Lips** tab: import a mouth file exported from Lip Sync Studio or another tool. **Blink** tab: place the eye box, then add blinks.
5. **Export** tab: choose size and frames, then **Export PNG Sequence**, **Current PNG** or **Video**.

On a phone, **Panel** opens the tabs and **Close panel** hides them. On the timeline, one finger moves the playhead and two fingers pan and zoom.

## Matte export
A matte is a white shape on black, used to cut the head out in a video editor or compositor.
1. **Export > Matte**: choose *Matte only* or *Colour and matte*.
2. Turn on **Show the matte on the stage** and adjust **Choke** (shrinks or grows the white), **Feather** (soft edge), **Hard edge** and **Invert**.
3. Export as usual. In VFX software, use the matte as a luma matte for the colour frames.

The app saves your work in the browser; **Save project** writes a file you should keep.

---

# Speech to text (Lip Sync Studio and Audio Studio, PC only)

It is hidden on phones and tablets. On Android, type the lines or use your keyboard's voice typing.

1. Open **Speech settings**. Choose a model. For *Other languages*, also choose the spoken language.
2. Choose where to keep it:
   - **Folder** (recommended): press **Choose folder** and pick an empty folder. The first run downloads the engine and model into it; later runs read them from there with no internet. Point both apps at the same folder to share one copy.
   - **Browser**: stored inside this browser. *Remove from browser* deletes it.
3. Press **Transcribe audio**. Check the words and names afterwards.

A folder you fill yourself needs:

```
engine/transformers.min.js, ort-wasm-simd.wasm, ort-wasm.wasm
models/Xenova/whisper-tiny.en/  (config.json, tokenizer.json, tokenizer_config.json,
    preprocessor_config.json, generation_config.json,
    onnx/encoder_model_quantized.onnx, onnx/decoder_model_merged_quantized.onnx)
```

The engine comes from `@xenova/transformers` 2.17.2 (`dist` folder). The page may stop responding while it transcribes. Choosing a folder to save into needs Chrome or Edge; other browsers can only read a filled folder.
