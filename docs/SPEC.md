# Animation Studio Forge (Studio Forge) — Full Archive & Master Specification v4

**Namespace:** `com.dvsstudio.studioforge`  
**GitHub Organization / Mirror Reference:** `dvs-studio` (Android source proprietary; public web repository mirrors references only)  
**Target Platform:** Android (`compileSdk = 36`, `targetSdk = 36`, `minSdk = 24` fallback / `26` recommended baseline)  
**Graphics Baseline:** Single `Choreographer`-driven OpenGL ES 2.0 / 3.0 game-loop engine with DX9-class minimal GLSL shaders and a Budget Profile for API 24–28 and low-RAM devices.

---

## Part A: Complete Conversation Log & Name/Autocorrect Corrections

1. **Particles, Arrays, VFX & 2.5D House Construct**
   * **User:** Requested an X/Y/Z particle/array emitter for infinite side-pan driving and forward travel, a VFX emitter for rain/fireflies with pinned image sequences (e.g., butterflies) while keeping characters 2D, and a 2D card-based house construct with no 3D realism.
   * **Assistant:** Proposed `PARTICLE_LITE` (scroller + VFX) and `CARD_STAGE_25D` (depth-sorted 2D cards).
   * **User:** Asked to split into two explicit types: `ARRAY_SCATTER` (uniform/randomized X/Y/Z, anti-overlap, rotation/scaling, `IMAGE` or `CARD_STAGE_25D`) and `PARTICLE_SPRAYER` (`RAIN` or `SPRAYER` with default firefly point, image, or image sequence).

2. **Full Compilation & Autocorrect Cleanup**
   * **User:** Requested full compilation, autocorrect fixes, expanded feature specs, suggestions/improvisations, summary, and downloadable `.md`.
   * **Corrections Applied:** *"animated Nitin"* → **animated motion**; *"new market start to end"* → **new marked start-to-end span**; *"okay the entire observation + head studio"* → **play the entire observer + Forge Head timeline**; *"features frustrated so far"* → **features discussed / finalized so far**; *"audio audio"* → **audio-only stem splitting**; *"9dof base sheet"* → **9-DOF (`3×3`) base grid sheet**; *"DX9-class"* → **lightweight GLSL ES 2.0/3.0 subset**.

3. **Rebranding Away from "Talker Studio"**
   * **User:** Rejected *Talker Studio* as too narrow for a full suite.
   * **Assistant:** Suggested *CardStage*, *RigStage*, *PlaneRig*, *StageCraft 2.5D*, *FolioMotion*, *KinoFrame*, *PivotDeck*, *TurnRig*, *Velo2D*, *CutoutLab*, *AnimDeck*, *CelForge*.
   * **User:** Renamed the project to **Animation Studio Forge** (**Studio Forge**).

4. **Visual Assets, 2D Fidelity, Extrusion Cost, Vector Fill & Layer Grouping**
   * **User:** Asked for updated `.md` plus Nano Banana 2 / in-app UI collages (mobile + tablet), icons, and splash screens.
   * **Visuals & Fidelity Check:** Three UI collages were generated in-thread; the third collage's `Forge Construct` tablet side drifted into extruded/isometric 3D-looking house geometry, which was flagged as a miss against the strict 2D flat-card rule. Additional image generation hit the session limit.
   * **User:** Asked about system cost of per-layer fake 2D extrusion.
   * **Assistant:** Explained fragment overdraw, draw-call multiplication, VRAM pressure, edge halos, and recommended gating any capability off by default on Budget Profiles.
   * **User:** Asked about 90° ground rotation, `VECTOR_SHAPE` (seamless texture fill, color fill, outline blur, roughing), and `LAYER_GROUP`.
   * **Assistant:** Confirmed all three fit OpenGL ES 2.0/3.0 with bake-on-edit caching and pass-through-first group FBO gating.

---

## Part B: Research & Engineering Decisions

* **Single Rendering Context:** One `Choreographer`-driven OpenGL ES 2.0/3.0 loop avoids multi-surface thrashing and keeps `HEAD_SOCKET` (`_chr.mp4` + `_matte.mp4`), `VFX_CHROMA_LOOP`, and `INK_FRAME_SPAN` synchronized.
* **Tile-Based Mobile GPU Economics:** Overdraw and offscreen FBOs dominate frame time on Mali/Adreno/PowerVR; keeping `CARD_STAGE_25D` flat, baking `VECTOR_SHAPE` roughing, and making `LAYER_GROUP` pass-through by default preserve API 24–28 frame pacing.
* **Licensing & Compliance:** Build-time `licenses.lock.json` feeds the home-page **About Animation Studio Forge** screen; `tier1_permissive` (MIT/BSD/Apache-2.0) preferred, `tier2_conditional_weights` gated separately, GPL avoided in binary.
* **Android API 24/26–36 Compatibility:** SAF + `filesDir` primary storage; `READ_MEDIA_*` on API 33+; `WRITE_EXTERNAL_STORAGE` capped at `maxSdkVersion="29"`; `MediaStore.Downloads` + `MediaScannerConnection` for AI Kit exports; `WorkManager` / `mediaProcessing` foreground service gated by `Build.VERSION`.

---

## Part C: Master Specification v4

### 1. Ecosystem Modules
* **`:core:contracts`** — Shared Kotlin data classes, `LayerType` registry, `CharacterRigManifest`, `licenses.lock.json` schema.
* **`:io:formats` & `:io:bridge`** — Atomic `.zip` streaming, suffix validation (`_chr` / `_matte` / `_meta.json`), lip-sync parsers (`.pgo`, `.dat`, `.tsv`).
* **`:engine:rig-core`** — Canonical bones, 2.5D twist spine, weighted turn-action links, flat `FloatArray` Verlet/PBD probes.
* **`:engine:stage-gl`** — `SurfaceTexture` OES video, luma/chroma shaders, instanced quads, edge feathering, Budget Profile.
* **Forge Stage** (`:app` / `:feature:stage`) — Live timeline, bone/physics runtime, Audio Mix Drawer (**Split**, **Fade**, **Volume**).
* **Forge Character** — Builder branch exporting directly to `:engine:rig-core`.
* **Forge Head** — 9-DOF (`3×3`) authoring, Mini Proxy Observer, paired `_chr.mp4` / `_matte.mp4` ZIP export, A/B take swap.
* **Forge Sync** — Zero-copy timestamp bridge.
* **Forge Audio** — DAW-lite (no VST/MIDI), hard-capped chunked stem splitter with modal lock, progress/ETA, and **Cancel**.
* **Forge Ink** (`:feature:canvas`, `:feature:ink-lite`) — Pinned `INK_FRAME_SPAN`, Alpha Choker (`-20` to `+20 px`), GPU feathering.
* **Forge Construct** — Flat 2D transparent card environment builder (`CARD_STAGE_25D`).
* **Forge AI Kit** — 4-file exporter (`_reference`, `_guide`, `_prompt.txt`, `_character`) to `Downloads/StudioForgeAI/<characterName>/` + gallery scan + clipboard copy.

### 2. Unified Layer Registry (`LayerType`)

| Layer Type | GPU Backing | Audio | Key Notes |
| :--- | :--- | :--- | :--- |
| `IMAGE` | Static Texture + Mesh | No | Props, limbs, 90°-rotated ground planes |
| `HEAD_SOCKET` | Dual Video/Seq + Luma Shader | Yes (`_chr`) | Forge Head round-trip |
| `WRAP_TILE_25D` | Seamless UV Tile + Twist Mesh | No | 360° wrap slider (`1x`/`2x`/`720`), Top/Mid/Bot twist |
| `MASK_SILHOUETTE` | Stencil / SDF Clip | No | Envelopes & cutouts |
| `VFX_CHROMA_LOOP` | Single Video + Key Shader | Optional | Bone-warped loop / manual scrub |
| `INK_FRAME_SPAN` | Bounding-Box Frame Cache | No | Pinned frame-by-frame scratch layer |
| `BONE_RIG` | Transform / Probe Solver | No | Shared rig runtime |
| `NULL_SOCKET` | Transform Only | No | Anchors & sockets |
| `ARRAY_SCATTER` | Instanced / Sorted Quads | No | `UNIFORM`/`RANDOMIZED` X/Y/Z, anti-overlap, `IMAGE`/`CARD_STAGE_25D` |
| `PARTICLE_SPRAYER` | Instanced VFX Quads | No | `RAIN`/`SPRAYER`, `DEFAULT_POINT`/`IMAGE`/`IMAGE_SEQUENCE` |
| `CARD_STAGE_25D` | Depth-Sorted 2D Quads | No | Flat 2D cards, zero extrusion |
| `VECTOR_SHAPE` | Cached Tessellation / Atlas | No | Color/gradient, seamless fill, outline blur, baked roughing |
| `LAYER_GROUP` | Pass-Through / Gated FBO | No | Hierarchy, pass-through default, gated isolation |
| `COLOR_TINT` | Shader Uniform Pass | No | Lighting & flashes |
| `CAMERA` | View Matrix | No | Pans, zooms, shake |

### 3. Improvisations & Next Steps
* Deterministic `Long` seeds for `ARRAY_SCATTER` cross-device replay.
* `MediaCodecList` pre-flight decoder cap on API 24–28.
* `Fast Draft` and `Exact Sync` proxy presets for Forge Head round-trips.
* `preBuild` Gradle `licenses.lock.json` generator and A/B Head Socket take history.