# Studio Suite: Mini Tutorial

Three offline, single-file web apps for making animated characters talk, cleaning up their voices, and cutting heads out of their backgrounds. Each app is one HTML file. Open it in a current Chrome, Edge, Firefox or Safari. No install, no account, and no server.

| File | App | Purpose |
| --- | --- | --- |
| `index.html` | Lip Sync Studio | Turn a script into timed mouth shapes, then export them to animation tools |
| `audio-studio.html` | Audio Studio | Record, edit, clean up and export voice and sound |
| `head-studio.html` | Head Studio | Animate a head from turn sheets and export frames or video with a transparent or matte background |

---

## What each app is for

### Lip Sync Studio
**Purpose:** Make a character's mouth move in step with dialogue.

**Use it when you want to:**
- Write a script and have it turned into timed mouth shapes (visemes).
- Preview the talking character with built-in or device voices.
- Export mouth data for Moho, Rhubarb or Papagayo, or export a video.
- Add subtitles in nine formats (SRT, VTT, ASS, LRC and others).

**Typical user:** an animator or hobbyist making a short dialogue scene.

### Audio Studio
**Purpose:** Edit and tidy up audio, then send it to Lip Sync Studio.

**Use it when you want to:**
- Record a voice on your phone or computer, or import recordings.
- Cut, join, fade, loop and mix several tracks.
- Remove background noise, fix level, and change the voice (test it with dials first).
- Export WAV, MP3, FLAC and other formats, or a ZIP of separate tracks.
- Batch-clean many files at once.

**Typical user:** someone preparing dialogue, narration or sound for an animation or video.

### Head Studio
**Purpose:** Animate a head by turning between pose drawings, then export frames or video.

**Use it when you want to:**
- Load a turn sheet (a grid of head poses) and move the head with a ball controller.
- Add blinks, a talking mouth from a lip file, and simple warping.
- Export a PNG sequence (ZIP), a single PNG or a WebM video.
- Export a **matte**: white where the head is, black elsewhere. This lets a video editor cut the head out of its background.

**Typical user:** an animator who draws head turns and needs a clean cut-out for compositing.

---

## Mini tutorial

### 1. Lip Sync Studio: a talking character in five steps
1. Open `index.html`. A two-character demo loads. Press **Play**.
2. In **Script**, type a line such as `{Alex} [s=0.2-E=3.0] <laugh> Good morning!` and press **Apply script**.
3. In **Voice**, choose **Built-in** and press **Generate all lines**.
4. Press **Play** to check the mouths. Adjust shapes with the **Edit** tool if needed.
5. In **Export**, choose mouth data (Moho or Rhubarb) or a video. Then press **Save project** in the top bar.

Tip: on a phone, tap the open section name again to close its panel.

### 2. Audio Studio: record, clean, export
1. Open `audio-studio.html`. Press the red button to record, or **Import** a file.
2. Drag along the time ruler to select a part. Press **Split** to cut at the playhead.
3. In **Clean**, select a stretch of background noise and press **Learn noise from selection**, then **Reduce noise** on the whole clip.
4. In **Voice**, open the **voice test window**. Turn the dials, press **Preview**, and only **Apply to selection** when you are happy.
5. In **Export**, pick a format and press **Export**. Press **Save project** to keep an editable copy (`.lsaudio`).

To send your audio to Lip Sync Studio: in **Export**, press **Send to Lip Sync Studio**. In Lip Sync Studio, use **Suite > Bring back** later.

Touch tips: drag a selected clip to move it; drag empty space to scroll; pinch to zoom; hold a track for its menu.

### 3. Head Studio: animate a head and export a matte
1. Open `head-studio.html`. In **Heads**, add a character, then add a head and choose its type (usually **9-DOF cross sheet**).
2. Press **Front sheet** and choose your turn sheet image. If the grid lines are wrong, press **Auto grid** or drag the yellow lines.
3. Drag the ball in the corner to turn the head. Releasing the ball writes a key at the playhead. Use **Key** and **Next key** to move through the animation.
4. In **Blink**, place the eye box and press **Blink at playhead**.
5. In **Export**, choose the size and frame range, then press **Export PNG Sequence (.zip)** or **Video (.webm)**.

**To make a matte:**
1. In **Heads**, if your sheet has a solid background, turn on **Remove sheet background** and press **Use the corner colour**.
2. In **Export > Matte**, choose *Colour and matte* from the **Export** list.
3. Adjust **Choke** (positive shrinks the white, negative grows it) and **Feather** (softens the edge). Turn on **Show the matte on the stage** to check it.
4. Export. Use the matte files as a luma matte in your video editor.

---

## Common questions

- **Does it need the internet?** No, except for two optional downloads: the Whisper speech model (PC only) and a converter for some audio formats in Audio Studio.
- **Where is my work kept?** The browser autosaves your session. Use **Save project** to keep a file you can reopen. Browser storage can be cleared, so keep your project files.
- **Does it work on a phone?** Yes, all three are touch-first. Some features (speech to text, large projects) work better on a computer.
- **Is my audio or artwork uploaded anywhere?** No. Files stay in your browser.

## Known limits
- Built-in voices are robotic. They are clear enough for timing and previews.
- Very large projects may slow a phone. Effects and exports run on the main thread, so the screen may pause while they work.
- Live speech recognition in a browser is not included. Speech to text runs on a computer only.
- The centre/side split in Audio Studio is a simple filter, not AI stem separation.
- Head Studio draws all characters at the same centre position when exporting "All characters".

## Where to read more
- `TUTORIAL.md`: full guide for all three apps
- `AGENTS.md`: current status and known limits for developers
- `CHANGELOG.md`: what changed in each version
