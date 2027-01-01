# Android plan and status

Source: `docs/SPEC.md` (master spec v4). Build instructions: `android/AGENTS.md`.

## Status
| Milestone | Status | Notes |
|---|---|---|
| Project skeleton, Gradle, CI APK build | Done (not compiled in this session) | No Gradle wrapper (network blocked here); CI uses Gradle 8.11.1 |
| M1 Contracts and formats | Done (not compiled here; new tests deferred past M9) | `LayerType`, `CharacterRigManifest`, `ProjectManifest` (hand-written JSON), `AtomicZip`, `ZipReader` (`SuffixValidator` + Zip Slip guards), Rhubarb, Moho `.dat`, and Papagayo `.dat` parsers |
| M2 Stage renderer | Skeleton | Clear only; textures next |
| M3 Head socket | Not started | |
| M4 Ink and Canvas | Not started | |
| M5 Audio | Not started | |
| M6 Construct, Array, Particle | Not started | |
| M7 AI Kit | Not started | |
| M8 Hub and suite | Not started | |
| M9 Polish | Not started | |

## Known gaps in the spec (to resolve with the owner)
1. `minSdk` is given as 24 (fallback) or 26 (recommended). This package uses 26.
2. Spec lists `WRITE_EXTERNAL_STORAGE` for API 24–29 only; the AI Kit path on API 26–28 needs it.
3. Spec mentions "Forge Stage" as `:app` or `:feature:stage`. This package keeps it in `:app` for now.
4. The spec's "Android API 24/26–36" range means 24 support is not guaranteed by the skeleton.

## Decisions carried over from the conversation
- Flat 2D card environments. No extrusion (the earlier third UI collage drifted into 3D and was rejected).
- Budget Profile on by default for low-RAM and API 24–28.
- Audio is DAW-lite, with no VST or MIDI.
- Studio Forge is the project name (Talker Studio was rejected).
