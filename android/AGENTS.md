# AGENTS.md: instructions for the AI agent building Studio Forge (Android)

Read this file, then `docs/SPEC.md` (master spec v4). If they disagree, the spec wins for product behaviour, and this file wins for code structure. Tell the owner about any conflict.

## 0. Ground rules
1. **Flat 2D only.** `CARD_STAGE_25D` and characters stay flat. Never add extrusion, isometric, or fake 3D look. A render that looks extruded is a bug.
2. **GLSL ES 2.0 subset only** for shaders. No compute shaders. Keep the Budget Profile (`BudgetProfile.BUDGET`) as the default for API 24–28 and low-RAM devices.
3. **Optional effects are off by default** on the budget profile (group FBO, vector roughing).
4. **One GL context.** All rendering happens in `StageRenderer`, driven by `GLSurfaceView`. No second surface.
5. **No allocations per frame** in the render or physics loop. Use `FloatArray` and reuse buffers.
6. **Modules are separate.** Dependencies flow one way: `core-contracts` ← `io-formats`, `engine-rig-core`, `engine-stage-gl` ← `app`. `core-contracts` depends on nothing Android.
7. **Licences.** Only MIT, BSD or Apache-2.0 in the binary (`LicenseTier.TIER1_PERMISSIVE`). Never GPL (`isAllowedInBinary()` enforces it). Add each dependency to `licenses.lock.json` when you add it.
8. **Storage.** Project data goes in `filesDir`. Rebuildable data (thumbnails, previews) goes in `cacheDir`. Write project files atomically: write `name.tmp`, then rename.
9. **API levels.** `minSdk = 26`. Guard APIs with `Build.VERSION.SDK_INT`. Do not add `WRITE_EXTERNAL_STORAGE` beyond `maxSdkVersion="29"`. Use `READ_MEDIA_*` on API 33+.
10. **Tests.** Every pure-Kotlin function gets a JUnit test in its module's `src/test`. GL code is tested on a device in `src/androidTest` (later milestone).

## 1. Build and verify (run after every change)
```
cd android
gradle test --no-daemon            # unit tests for all JVM and library modules
gradle :app:assembleDebug --no-daemon
```
CI (`.github/workflows/android-apk.yml`) does the same and uploads the APK. Do not commit a Gradle wrapper that was generated without network access; let CI use the installed Gradle 8.11.1, or regenerate the wrapper on a machine that can reach `services.gradle.org`.

## 2. Module map (spec section C.1)
| Module | Path | Contents now | Next |
|---|---|---|---|
| `:core-contracts` | `core-contracts/` | `LayerType`, `CharacterRigManifest`, `LicenseEntry`, `ProjectLimits`, `ProjectManifest` (`LayerRef`), `SceneLayerConfigs` | complete for M1–M9 |
| `:io-formats` | `io-formats/` | `SuffixValidator`, `LipSyncParsers` (Rhubarb, Moho `.dat`, Papagayo `.dat`), `AtomicZip`, `ZipReader`, `PgoProjectParser` | complete for M1–M9 |
| `:engine-rig-core` | `engine-rig-core/` | `Verlet`, `TurnPose`, `BoneRig` (twist spine, turn-action links) | complete for M1–M9 |
| `:engine-stage-gl` | `engine-stage-gl/` | `BudgetProfile`, `Shaders` (GLES 2.0), `OrthoMatrix`, `GlProgram`, `Texture2D`, `QuadBatch`, `HeadSocketPlayer`, `MediaCodecPreFlight`, `CardStage25DSorter`, `ArrayScatterGenerator`, `ParticleSprayerSystem`, `StageRenderer` | complete for M1–M9 |
| `:feature:canvas` | `feature/canvas/` | `TileCanvas` (256x256), `history/UndoJournal` (40 cap), `AlphaChoker`, `CanvasExporter` | complete for M4 |
| `:audio` | `audio/` | `AudioClip` (Split/Fade/Volume), `AudioDecoder` (WAV/MP3), `AudioTrackPlayer`, `StemSplitterWorker` (`WorkManager`) | complete for M5 |
| `:ai-kit` | `ai-kit/` | `AiKitExporter` (4-file `MediaStore.Downloads` exporter + scan + clipboard) | complete for M7 |
| `:app` | `app/` | `MainActivity` (phone tabs + tablet draggable split + single GL view), `SuiteHub`, `LicensesRepository`, `LicensesActivity`, `generateLicensesLock` | complete for M8–M9 |

All milestone modules are implemented (external Gradle build/test pass pending; new test suites deferred).

## 3. Milestones with coding instructions

### M1. Shared contracts and formats (done — CI compile pending; new tests deferred past M9)
- Add `ProjectManifest` in `core-contracts`: `name`, `fps`, `width`, `height`, `layers: List<LayerRef>`, `schemaVersion = 1`. Write `toJson()` and `fromJson()` by hand (no reflection library).
- In `io-formats`, add `AtomicZip` that writes to `<name>.tmp` and renames on success, and `ZipReader` that validates `_chr`, `_matte` and `_meta.json` names with `SuffixValidator`.
- Add Papagayo `.dat` parsing to `LipSyncParsers` (header line then `frame<TAB>phoneme`; map phonemes with the Papagayo names from spec 3.3).
- Tests: round-trip a manifest; reject a bad zip; atomic write leaves no `.tmp` on success.

### M2. Stage renderer (done — external compile/test pending)
- In `engine-stage-gl`, add `Texture2D` (load a `Bitmap` with `GLUtils.texImage2D`, power-of-two not required on GLES 2.0 only if you use `CLAMP_TO_EDGE` and no mipmaps).
- Add `QuadBatch`: a `FloatArray` of interleaved `aPos`, `aUv`, filled each frame. Draw with `glDrawElements`.
- Use `Shaders.QUAD_VERTEX` and `Shaders.TEXTURE_FRAGMENT`. Set `uMvp` from a 4x4 orthographic matrix built in `FloatArray`.
- Draw `IMAGE` layers in order (`Layer.zIndex`), honouring `BudgetProfile.maxTextureSize` (downscale bitmaps larger than that).
- Test on a device: 30 layers of 1024px images must hold 60 fps on a mid-range phone.

### M3. Head socket (luma matte) (done — external compile/test pending)
- Decode `_chr` and `_matte` frames with `MediaCodec` + `SurfaceTexture` (OES texture). Sample both in `Shaders.LUMA_FRAGMENT`.
- Sync the two streams by frame index, not by timestamp, so they cannot drift (spec: zero-copy timestamp bridge).
- Keep one decoder per socket. Release it on pause.

### M4. Ink and Canvas (`:feature:canvas`) (done — external compile/test pending)
- Layers as bitmap tiles (256x256). Brush strokes write to the tile, then mark it dirty.
- Undo journal in `history/` (capped at 40 entries, matching the web apps).
- Alpha choker: range `-20` to `+20` px (`ProjectLimits.INK_OFFSET_MIN_PX..MAX`), applied in a fragment shader.
- Export PNG with transparency; export matte (white on black).

### M5. Audio (`:audio`) (done — external compile/test pending)
- DAW-lite only: no VST, no MIDI. Use `AudioTrack` for playback, decode with `MediaExtractor` and `MediaCodec`.
- Stem splitter runs in a `WorkManager` job with a progress callback, a modal lock, and a Cancel button. Hard cap on file length (spec value).
- Audio formats supported: WAV and MP3 first. FLAC later.

### M6. Construct and Array/Particle layers (done — external compile/test pending)
- `CARD_STAGE_25D`: depth-sorted flat quads. Sort by `z` each frame with a stable sort.
- `ARRAY_SCATTER`: `UNIFORM` or `RANDOMIZED` using a `Long` seed stored in the project (deterministic replay). Anti-overlap check by bounding box.
- `PARTICLE_SPRAYER`: `RAIN` or `SPRAYER`; instanced quads; cap the instance count on the budget profile.

### M7. AI Kit export (done — external compile/test pending)
- Write four files to `Downloads/StudioForgeAI/<characterName>/` using `MediaStore.Downloads` on API 29+, and a plain path only on API 26–28 with `WRITE_EXTERNAL_STORAGE` (`maxSdkVersion="29"`).
- Files: `_reference`, `_guide`, `_prompt.txt`, `_character`. Then run `MediaScannerConnection` and copy the prompt to the clipboard.

### M8. Hub and suite integration (done — external compile/test pending)
- Add `<queries>` entries for sibling packages. Detect installed siblings with `PackageManager`.
- Share project bundles with `FileProvider` (share sheet, `content://` URIs). Add the signature-protected `ContentProvider` only when the sibling apps exist (`android:protectionLevel="signature"`).
- Never use `sharedUserId`.

### M9. Polish (done — external compile/test pending)
- Tablet two-pane layout with a draggable divider; phone tab bar.
- `documentLaunchMode="always"` on the project activity so each project opens in its own window.
- Licence screen reads the build-time `licenses.lock.json`; add a Gradle task that generates it from the dependency list.

## 4. Definition of done for any change
- `gradle test` passes and `:app:assembleDebug` builds.
- New public functions have a test.
- No new permissions unless the spec names them.
- No GPL dependency.
- Update the table in section 2 and the status in `docs/ANDROID_PLAN.md`.

## 5. GitHub CI build, test, and troubleshooting handover (for ChatGPT)
All milestones M1–M9 are implemented in source, **but were NOT compiled or test-run** in the authoring environment (no JDK, Gradle, or Android SDK was installed). You are responsible for verifying, troubleshooting, and getting a green CI build directly from GitHub.

### How to run tests and build directly on GitHub
1. Ensure `android/`, `docs/`, and `.github/workflows/android-apk.yml` are pushed to `main` directly from the repository folders. Never create `.zip` archives without explicit owner approval; for incoming `.zip` uploads (from Claude), extract to temp, compare every file, merge only newer updates directly into their folders, and delete the `.zip` afterwards.
2. Trigger **Actions → Build Android APK** (`workflow_dispatch`, or automatically on push touching `android/**` or `.github/workflows/android-apk.yml`).
3. The workflow runs on `ubuntu-latest` with Temurin JDK 17, Gradle 8.11.1, Android SDK `platforms;android-36` + `build-tools;36.0.0`, generates a temporary CI keystore, then executes:
   ```bash
   cd android
   gradle test --no-daemon
   gradle :app:assembleDebug --no-daemon
   ```
4. Download the uploaded artifact `studio-forge-debug-apk` (`android/app/build/outputs/apk/debug/*.apk`) once green.

### What to inspect and fix if the first compile or test fails
Iterate autonomously on the branch until **both** `gradle test --no-daemon` and `gradle :app:assembleDebug --no-daemon` succeed:
- **Gradle / AGP / SDK versions:** Check `android/build.gradle.kts` (`agp 8.9.1`, `kotlin 2.0.21`) against Gradle `8.11.1` and `platforms;android-36` / `build-tools;36.0.0` (if `sdkmanager` names differ in GitHub runner images, update only the workflow step or align `compileSdk`/`targetSdk` only as a last resort while noting it in `docs/ANDROID_PLAN.md`).
- **Missing module plugin or transitive dependency:** Verify `:feature:canvas`, `:audio`, and `:ai-kit` resolve `org.jetbrains.kotlin.android`, `androidx.work:work-runtime:2.9.1`, and `androidx.core.content.FileProvider` (if `FileProvider` is not pulled transitively by `appcompat`, add `androidx.core:core:1.13.1` [Apache-2.0] and register it in `generateLicensesLock`).
- **JVM / Android API compatibility (`minSdk = 26`):** Check Kotlin type inference, `Build.VERSION.SDK_INT` guards in `AiKitExporter` / `MediaCodecPreFlight` / `SuiteHub`, `WorkManager` `getWorkInfoByIdLiveData` observer types, and `GLES11Ext.GL_TEXTURE_EXTERNAL_OES` usage.
- **Keep existing tests passing:** `ContractsTest.kt`, `IoFormatsTest.kt`, `RigTest.kt`, and `BudgetProfileTest.kt` must all pass without weakening assertions. In particular, keep `LayerType.CARD_STAGE_25D.implemented == false` unless you explicitly update the spec and test together.
- **Add deferred unit tests (after first green compile):** Add pure-Kotlin JUnit tests for:
  - M1: `ProjectManifest.toJson()` / `fromJson()` round-trip & invalid JSON rejection; `AtomicZip` (leaves no `.tmp` on success or failure); `ZipReader` (rejects Zip Slip & unpaired `_chr`/`_matte`); `LipSyncParsers.parsePapagayoDat` (headers, tabs/spaces, `#` comments, invalid header).
  - M1/io: `PgoProjectParser.parseSummary`.
  - M2/rig: `BoneRig.solve()` hierarchy, twist spine, turn links; `OrthoMatrix.ortho`.
  - M4: `UndoJournal` 40-entry cap & undo/redo; `AlphaChoker.clampOffset` (`-20..+20`).
  - M5: `AudioClip.splitAt` and `gainAt` fade/volume envelopes.
  - M6: `CardStage25DSorter` stable z-sort; `ArrayScatterGenerator` deterministic `Long` seed replay & anti-overlap.
  - M7: `AiKitExporter.sanitizeName`.
- **Android Lint / Release hygiene:** Run `gradle :app:lintDebug --no-daemon` if helpful. Confirm zero GPL dependencies appear in `generateLicensesLock` / `licenses.lock.json`, no `sharedUserId`, `WRITE_EXTERNAL_STORAGE` stays capped at `maxSdkVersion="29"`, shaders stay GLSL ES 2.0 only, and `CARD_STAGE_25D` stays strictly flat 2D.
- **Record results:** Update the status rows in `docs/ANDROID_PLAN.md` and Section 2 of this file to mark verified CI pass/fail status, commit fixes cleanly, and confirm `studio-forge-debug-apk` builds cleanly.

