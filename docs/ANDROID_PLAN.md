# Android plan and status

Source: `docs/SPEC.md` (master spec v4). Build instructions: `android/AGENTS.md`.

## Status
| Milestone | Status | Notes |
|---|---|---|
| Project skeleton, Gradle, CI APK build | Done (not compiled in this session) | No Gradle wrapper (network blocked here); CI uses Gradle 8.11.1 |
| M1 Contracts and formats | Done (not compiled here) | `LayerType`, `CharacterRigManifest`, `ProjectManifest` (`LayerRef`, hand-written JSON), `SceneLayerConfigs`, `AtomicZip`, `ZipReader` (`SuffixValidator` + Zip Slip guards), `PgoProjectParser`, Rhubarb, Moho `.dat`, and Papagayo `.dat` parsers |
| M2 Stage renderer | Done (not compiled here) | `BoneRig` (twist spine + turn links), `OrthoMatrix`, `GlProgram`, `Texture2D` (respects `BudgetProfile.maxTextureSize`), `QuadBatch` (`glDrawElements`), `StageRenderer` (single GLES 2.0 context) |
| M3 Head socket | Done (not compiled here) | `HeadSocketPlayer` (`MediaCodec` + dual `SurfaceTexture` OES luma matte synced by frame index, A/B take swap, `FAST_DRAFT`/`EXACT_SYNC`), `MediaCodecPreFlight` decoder cap |
| M4 Ink and Canvas | Done (not compiled here) | `:feature:canvas` module: `TileCanvas` (256x256 tiles), `UndoJournal` (40-entry cap), `AlphaChoker` (`-20..+20 px`), `CanvasExporter` (atomic transparent PNG + white-on-black matte) |
| M5 Audio | Done (not compiled here) | `:audio` module: DAW-lite `AudioClip` (Split/Fade/Volume), `AudioDecoder` (WAV PCM + MediaCodec MP3), `AudioTrackPlayer`, `StemSplitterWorker` (`WorkManager` progress/ETA/Cancel + hard cap) |
| M6 Construct, Array, Particle | Done (not compiled here) | `CardStage25DSorter` (flat 2D stable z-sort, zero extrusion), `ArrayScatterGenerator` (`Long` SplitMix64 seed + AABB anti-overlap), `ParticleSprayerSystem` (capped by `BudgetProfile`) |
| M7 AI Kit | Done (not compiled here) | `:ai-kit` module: `AiKitExporter` writing `_reference.png`, `_guide.png`, `_prompt.txt`, `_character.json` via `MediaStore.Downloads` (API 29+) / legacy Downloads + scan + clipboard |
| M8 Hub and suite | Done (not compiled here) | `<queries>` sibling discovery, `FileProvider` `content://` bundle sharing (`SuiteHub`), API-scoped permissions, no `sharedUserId` |
| M9 Polish | Done (not compiled here) | Phone tab bar + tablet draggable two-pane divider in `MainActivity`, `documentLaunchMode="always"`, `generateLicensesLock` preBuild Gradle task (blocks GPL), `LicensesRepository`, `LicensesActivity` |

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
