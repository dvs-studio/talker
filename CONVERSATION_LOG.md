> **First instruction for any agent:** read `AGENT_HANDOVER.md` first (contracts and invariants), then `AGENTS.md` (status and plan), then `API_REFERENCE.md` (where code lives). Do not edit generated HTML; change `app-src/`, `studio-src/` or `head-studio-src/` and rebuild.

# Conversation log: Victory's studio suite

This is a summary of the working sessions, not a verbatim transcript. Newest entries are at the bottom.

## Summary of decisions
- **Lip Sync Studio** is at v3.5 (v3.3 added: Suite section, speech-to-text restored (PC only; hidden on Android, iPhone and iPad), selection fades, loop handle, en/em-dash timer fix).
- **Audio Studio** is a second standalone app with its own project format (`.lsaudio`), effects, export formats and bridge to Lip Sync Studio.
- **Head Studio** is a third app. Phase one and phase two (Lucide icons, per-character finishing, offline PNG sequence `.zip`, single PNG, and WebM video export) are built.
- Speech-to-text is folder-based (File System Access) or IndexedDB, and only on PC.
- Work waits for explicit go-ahead before code changes on new features. Questions are answered in text first.
- Preference: complete replacement files over patch commands; a heads-up on scope before writing code.

## Open items
- **Deferred / external:** `"biker UI guide"` was a typo (Victory will discuss with the other agent AI); `"grass and foliage"` belongs to the main Android app (full-featured animation multimedia utility build), not Head Studio.
- Phone check of the apps on a real device.

## Session log
- Lip Sync Studio v3.1, v3.2 and v3.3 delivered as zips. Audio Studio tests (27 checks) and main app feature tests (31 checks) pass with zero page errors.
- Speech-to-text tested with the tiny Whisper model offline. One known error on a test sentence ("Hello" became "Well"), recorded as a limitation.
- Head Studio phase one: SVG mouth library, layout, markup, app logic, build block. Smoke test passed (pose mapping, interpolation, lip parsing, zero page errors on desktop and phone sizes). Layout fixed for tabs and transport.
- Bundle `three-studio-suite.zip` delivered with the three apps and Markdown docs.
- Added `API_REFERENCE.md` (line references for all three apps) and this log to the bundle.
- Extracted updated full-source `three-studio-suite.zip` (`build.py`, `app-src/`, `studio-src/`, `head-studio-src/`), removed the zip, added Head Studio Phase 2 (icons, per-character finishing, PNG sequence `.zip` / single PNG / WebM export, wider touch grid hitboxes), updated Suite card to `Ready`, updated `AGENTS.md` / `CHANGELOG.md` / `HEAD_STUDIO.md`, and rebuilt all three standalone HTML apps.
- Victory clarified the three Head Studio spec phrases: `"biker UI guide"` was a typo (to discuss with the other agent AI); `"matte-choker"` means a white-items-on-black-background matte export mode for VFX background removal (noted for next plan); `"grass and foliage"` belongs to the separate main Android animation multimedia utility app. Updated `head-studio-src/HEAD_STUDIO.md` and `CONVERSATION_LOG.md`. No code changes made.

- 2026-12-30/31: Victory approved the whole backlog, to be done one app at a time. Built: phrase and word dragging (main app); voice test window, speech, merge, track ZIP, ducking, centre/side split, batch, loops, noise profiles, spectrogram, persistent undo (Audio Studio); matte export, background removal, autosave and phone fixes (Head Studio); bug fixes in all three; browser tests; GitHub unpack action. Version 3.5.

 
- 2027-01-02: Implemented the assigned About tab, developer card, full licence disclosure and ad controls across all three web apps. The build now embeds LICENSES.txt and configures standalone ad defaults; source mode remains opt-in/off. Added browser regression assertions and a GitHub Actions workflow for rebuild/test. Physical device and non-Chromium verification remain outstanding.

- CI troubleshooting: the first npm install hit an upstream Vite/esbuild optional-peer resolution conflict before the build; switched the workflow to the repository's bun.lock-based installer. The corrected run completed successfully, rebuilt all three standalone apps and passed all browser suites. Generated artifacts and bun.lock were committed to main at 35c8d8391c19d7ddbb53d5c2adc7b0932b50b787.
