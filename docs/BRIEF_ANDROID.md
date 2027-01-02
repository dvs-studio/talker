# Brief for the Android build (M1–M9 Complete)

**What was built:** The full 8-module Gradle project for **Animation Studio Forge** (`android/`):
- `:core-contracts` (`LayerType`, `CharacterRigManifest`, `ProjectManifest` + `LayerRef` hand-written JSON, `LicenseEntry`, `ProjectLimits`, `SceneLayerConfigs`)
- `:io-formats` (`SuffixValidator`, `LipSyncParsers` for Rhubarb/Moho/Papagayo `.dat`, `AtomicZip`, `ZipReader`, `PgoProjectParser`)
- `:engine-rig-core` (`Verlet`, `TurnPose`, `BoneRig` twist spine + turn-action links)
- `:engine-stage-gl` (`BudgetProfile`, GLSL ES 2.0 `Shaders`, `OrthoMatrix`, `GlProgram`, `Texture2D`, `QuadBatch`, `MediaCodecPreFlight`, `HeadSocketPlayer`, `CardStage25DSorter`, `ArrayScatterGenerator`, `ParticleSprayerSystem`, single-context `StageRenderer`)
- `:feature:canvas` (`TileCanvas` 256×256 tiles, `history/UndoJournal` 40-entry cap, `AlphaChoker` `-20..+20 px`, `CanvasExporter` atomic PNG + white-on-black matte)
- `:audio` (DAW-lite `AudioClip`, `AudioDecoder` WAV/MP3, `AudioTrackPlayer`, `StemSplitterWorker` via `WorkManager`)
- `:ai-kit` (`AiKitExporter` 4-file `MediaStore.Downloads` API 29+ / legacy API 26–28 exporter + scan + clipboard)
- `:app` (`MainActivity` phone tab bar + tablet draggable two-pane divider + single GLES 2.0 view, `SuiteHub` with `<queries>` and `FileProvider`, `LicensesRepository`, `LicensesActivity`, `generateLicensesLock` preBuild Gradle task)

**What was NOT run here:** The authoring container has no JDK, Gradle, or Android SDK, and new unit test suites were deferred until after M9. Only static Python checks (delimiter balance, package-to-path match, XML well-formedness, dependency direction, GLES 2.0-only tokens, SDK levels, GPL check) were executed — all passed with 0 errors.

**Next step (for ChatGPT via GitHub):** Push/commit `android/`, `docs/`, and `.github/workflows/android-apk.yml` to `main` (or trigger `workflow_dispatch`), run **Build Android APK**, read any Gradle/Kotlin/Lint/JUnit errors, fix them in place while respecting the ground rules in `android/AGENTS.md`, write the deferred M1–M9 unit tests, and iterate until both `gradle test --no-daemon` and `gradle :app:assembleDebug --no-daemon` pass cleanly and upload `studio-forge-debug-apk`.
