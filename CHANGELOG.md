# Changelog

## 3.6 (2027-01-02)
### All three web apps
- Completed the About/profile, licence disclosure and advertising task across Lip Sync Studio, Audio Studio and Head Studio.
- Added the complete third-party licence text to each standalone build, with an expandable display in About.
- Added ADS_COMPULSORY (default True) for standalone ads; set it to False for an opt-in toggle. Source-mode apps default off.
- Added optional author-file handling, About/licence/ad browser assertions, and a web build/test workflow.

## 3.5 (2026-12-31)
### Lip Sync Studio
- Edit tool: move, stretch and reorder phrases and words, by mouse or touch.
- Fixed: text in an opened project's character colours could run as page code; video export could cut the audio at an old selection; subtitle and time readouts could show 60.00 or ,1000; Moho blink and mouth files now start with `MohoSwitch1`; changing the frame rate now refreshes every readout.

### Audio Studio
- New: voice test window with rotary dials, preview and saved presets; text to speech (offline voices); merge tracks; export all tracks as a ZIP; auto-ducking; centre/side split; batch processing; saved loops; saved noise profiles; spectrogram view; undo history kept across reloads.
- Fixed: recording could be interrupted by pressing Space; a clip could keep a fade longer than itself after processing; an opened project file is now checked before use.
- The file grew by about 1.2 MB because it now carries the pronunciation dictionary.

### Head Studio
- New: white-on-black matte export (choke, feather, hard edge, invert, live preview; colour, matte or both); background removal for sheets without transparency; autosave; New project.
- Fixed: the panel could not be closed on a phone; long timelines stopped drawing; finishing adjustments looked soft on high-density screens; video export ran long on slow devices; removing a character or head asks first.
- Timeline: two fingers now pan and zoom.

### Project
- Browser tests in `tests/`, generated `API_REFERENCE.md`, reusable GitHub action that unpacks an uploaded zip.

## 3.4 (2026-12-30) — Head Studio Phase 2
- **Head Studio (`head-studio.html`)**: added Lucide icons across topbar, tabs, actions, and transport (with dynamic Play/Pause swap via `HEAD_ICONS`).
- **Export tab enabled**: offline zero-dependency `.zip` writer (CRC32 + STORE) for **PNG Sequence (.zip)**, **Current Frame (.png)**, and **Video (.webm)** with transparent or solid-colour backgrounds (green/blue/dark/white swatches), resolution presets or custom dimensions, single or all-character compositing, frame range, prefix, zero-padding, progress bar, and Cancel.
- **Per-character finishing look**: brightness, contrast, saturation, and optional tint (`source-atop`, preserving alpha) applied consistently on stage and export; backward-compatible with Phase 1 `.headstudio.json` files.
- **Touch polish**: wider 18px sheet grid line drag hitbox and `pointercancel` cleanup on interactive canvases.
- **Lip Sync Studio Suite card**: updated Head Studio badge from `Planned` to `Ready`.

## 3.3 (2026-12-29)
- Speech to text: PC only, from a folder or browser storage, with model and language settings. Hidden on phones and tablets.
- Audio Studio: selection fade in / out / both; loop handle (mouse drag, touch double-tap); loops now repeat without a gap.
- Script timers accept the long dash that autocorrect inserts.

## 3.2 (2026-12-29)
- **Audio Studio**: first version (multitrack editing, recording, clean-up, voice effects, subtitles, import and export, project save and autosave).
- **Handoff**: Suite > Send audio / Bring back. Mouth shapes follow re-timed lines.
- `build.py` now writes both apps.

## 3.1 (2026-12-29)
- New **Suite** section linking to Audio Studio and Head Studio (placeholder pages; the tools are not built).
- Added `TUTORIAL.md`, `AGENTS.md`, `CHANGELOG.md`.

## 3.0 (2026-12-27)
### Added
- New layout with collapsible groups, inspector, resizable timeline, overview strip, focus mode, phone layout.
- Offline formant speech engine with the CMU dictionary; audio and mouth shapes share timings.
- Device voices: measure and sync, per-line recording, import and split.
- Single self-contained `index.html` built from `app-src/`.

### Fixed
- Artwork and fonts did not load from the standalone file.
- Microphone capture left echo cancelling on.
- Undo did not restore audio.
- Project files lost blink markers; opening a project kept the old audio.
- Voice changer speed compounded and shifted pitch.
- Pasted LRC and MicroDVD subtitles were read as JSON.
- "Save app copy" saved the modified page.
- Space on a focused button fired twice.

## 2.5 and earlier
See `CONVERSATION_LOG.md` and `IMPLEMENTATION_PLANS_ARCHIVE.md`.
