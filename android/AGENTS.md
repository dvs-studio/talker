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
| `:core-contracts` | `core-contracts/` | `LayerType`, `CharacterRigManifest`, `LicenseEntry`, `ProjectLimits`, `ProjectManifest` (`LayerRef`, hand-written JSON) | keep schema stable; add M2+ layer configs |
| `:io-formats` | `io-formats/` | `SuffixValidator`, `LipSyncParsers` (Rhubarb, Moho `.dat`, Papagayo `.dat`), `AtomicZip`, `ZipReader` | `.pgo` hybrid project reader/writer |
| `:engine-rig-core` | `engine-rig-core/` | `Verlet`, `TurnPose` | bone hierarchy, twist spine, turn-action links |
| `:engine-stage-gl` | `engine-stage-gl/` | `BudgetProfile`, `Shaders`, `StageRenderer` (clear only) | textured quads, luma shader, instancing |
| `:app` | `app/` | `MainActivity` (GL view), `AppInfo` | screens: Stage, Head, Ink, Audio, Construct, AI Kit |

Spec modules not yet created: `:feature:canvas`, `:feature:ink-lite`, `:feature:stage`, `:audio`, `:ai-kit`. Create each as a library module when its milestone starts.

## 3. Milestones with coding instructions

### M1. Shared contracts and formats (done — CI compile pending; new tests deferred past M9)
- Add `ProjectManifest` in `core-contracts`: `name`, `fps`, `width`, `height`, `layers: List<LayerRef>`, `schemaVersion = 1`. Write `toJson()` and `fromJson()` by hand (no reflection library).
- In `io-formats`, add `AtomicZip` that writes to `<name>.tmp` and renames on success, and `ZipReader` that validates `_chr`, `_matte` and `_meta.json` names with `SuffixValidator`.
- Add Papagayo `.dat` parsing to `LipSyncParsers` (header line then `frame<TAB>phoneme`; map phonemes with the Papagayo names from spec 3.3).
- Tests: round-trip a manifest; reject a bad zip; atomic write leaves no `.tmp` on success.

### M2. Stage renderer
- In `engine-stage-gl`, add `Texture2D` (load a `Bitmap` with `GLUtils.texImage2D`, power-of-two not required on GLES 2.0 only if you use `CLAMP_TO_EDGE` and no mipmaps).
- Add `QuadBatch`: a `FloatArray` of interleaved `aPos`, `aUv`, filled each frame. Draw with `glDrawElements`.
- Use `Shaders.QUAD_VERTEX` and `Shaders.TEXTURE_FRAGMENT`. Set `uMvp` from a 4x4 orthographic matrix built in `FloatArray`.
- Draw `IMAGE` layers in order (`Layer.zIndex`), honouring `BudgetProfile.maxTextureSize` (downscale bitmaps larger than that).
- Test on a device: 30 layers of 1024px images must hold 60 fps on a mid-range phone.

### M3. Head socket (luma matte)
- Decode `_chr` and `_matte` frames with `MediaCodec` + `SurfaceTexture` (OES texture). Sample both in `Shaders.LUMA_FRAGMENT`.
- Sync the two streams by frame index, not by timestamp, so they cannot drift (spec: zero-copy timestamp bridge).
- Keep one decoder per socket. Release it on pause.

### M4. Ink and Canvas (`:feature:canvas`)
- Layers as bitmap tiles (256x256). Brush strokes write to the tile, then mark it dirty.
- Undo journal in `history/` (capped at 40 entries, matching the web apps).
- Alpha choker: range `-20` to `+20` px (`ProjectLimits.INK_OFFSET_MIN_PX..MAX`), applied in a fragment shader.
- Export PNG with transparency; export matte (white on black).

### M5. Audio (`:audio`)
- DAW-lite only: no VST, no MIDI. Use `AudioTrack` for playback, decode with `MediaExtractor` and `MediaCodec`.
- Stem splitter runs in a `WorkManager` job with a progress callback, a modal lock, and a Cancel button. Hard cap on file length (spec value).
- Audio formats supported: WAV and MP3 first. FLAC later.

### M6. Construct and Array/Particle layers
- `CARD_STAGE_25D`: depth-sorted flat quads. Sort by `z` each frame with a stable sort.
- `ARRAY_SCATTER`: `UNIFORM` or `RANDOMIZED` using a `Long` seed stored in the project (deterministic replay). Anti-overlap check by bounding box.
- `PARTICLE_SPRAYER`: `RAIN` or `SPRAYER`; instanced quads; cap the instance count on the budget profile.

### M7. AI Kit export
- Write four files to `Downloads/StudioForgeAI/<characterName>/` using `MediaStore.Downloads` on API 29+, and a plain path only on API 26–28 with `WRITE_EXTERNAL_STORAGE` (`maxSdkVersion="29"`).
- Files: `_reference`, `_guide`, `_prompt.txt`, `_character`. Then run `MediaScannerConnection` and copy the prompt to the clipboard.

### M8. Hub and suite integration
- Add `<queries>` entries for sibling packages. Detect installed siblings with `PackageManager`.
- Share project bundles with `FileProvider` (share sheet, `content://` URIs). Add the signature-protected `ContentProvider` only when the sibling apps exist (`android:protectionLevel="signature"`).
- Never use `sharedUserId`.

### M9. Polish
- Tablet two-pane layout with a draggable divider; phone tab bar.
- `documentLaunchMode="always"` on the project activity so each project opens in its own window.
- Licence screen reads the build-time `licenses.lock.json`; add a Gradle task that generates it from the dependency list.

## 4. Definition of done for any change
- `gradle test` passes and `:app:assembleDebug` builds.
- New public functions have a test.
- No new permissions unless the spec names them.
- No GPL dependency.
- Update the table in section 2 and the status in `docs/ANDROID_PLAN.md`.
