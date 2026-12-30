# Lip Sync Studio 3.3

Includes **Audio Studio** (`audio-studio.html`); see `TUTORIAL.md`, part 2.

A single HTML file for lip-sync animation: script to speech, mouth shapes, timeline editing, and export to Moho, Rhubarb, Papagayo (.pgo), subtitles and video.

## Run it
Open `index.html` in a current Chrome, Edge, Firefox or Safari. No server, install or internet connection is needed. The only online feature is **Script > Transcribe audio**, which downloads a Whisper model.

Guides: `TUTORIAL.md` (all features), `AGENTS.md` (status and plan), `CHANGELOG.md`.

## Quick start
1. **Script**: write lines as `{Name} [s=0.5-E=3.2] words`, then **Apply script**.
2. **Voice**: pick **Built-in** and press **Generate all lines**, or use **Device voices** (below).
3. Adjust shapes on the timeline (**Edit** tool).
4. **Export** mouth data, video, blinks or the project.

## Device (operating system) voices
Browsers do not give web pages the audio of system voices directly. There are three ways round it:

| Way | What you get | Needs |
| --- | --- | --- |
| Measure and sync | Mouths and cues timed to the real voice; the voice speaks live during playback. No audio file. | Nothing |
| Record | The voice as audio on the timeline | System audio (Chrome/Edge on Windows or ChromeOS, "Entire screen" + share system audio) or a microphone near the speakers |
| Import recording | Your own recording split at the pauses, one piece per line | Any recorder |

Video export and WAV download contain recorded or built-in speech only, not live device speech.

## Good to know
- The built-in voice is a formant synthesizer: clear enough for timing and previews, but robotic.
- Projects (`.pgo`) and the browser autosave hold script and timing, never audio.
- Custom PNG mouths: Cast > Custom mouth artwork (`AI, E, O, U, WQ, FV, L, MBP, etc, rest`).

## Rebuild from source
```
npm install
python3 build.py
```
Sources are in `app-src/`; `index.html` is generated, so edit the sources. The React files under `src/` are unused stubs from the original template.

## Third-party
CMU Pronouncing Dictionary (BSD), Lucide icons (ISC), Inter and JetBrains Mono (SIL OFL).
