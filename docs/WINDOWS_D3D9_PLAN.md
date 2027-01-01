# Windows D3D9 plan (future, not started)

Status: planning only. Do not start until the Android M1–M4 milestones are done.

## Target
- Windows 7 SP1 or later, 32-bit and 64-bit.
- Direct3D 9 (D3D9) with Shader Model 2.0 pixel shaders. No D3D10 or D3D11 calls.
- Minimum GPU: any D3D9 card with SM2.0 (for example Intel HD Graphics 3000 and later).
- Same project format as the Android app, so projects move between platforms unchanged.

## Suggested stack
- Language: C++17, built with MSVC 2015 or later (to keep Win7 support). Avoid C++20 library features that need newer Windows runtimes.
- Window and input: Win32 with raw input for stylus and pen pressure (WM_POINTER on Win8+; fall back to WM_MOUSE and WinTab on Win7).
- Rendering: D3D9 device, one swap chain, one render loop (the same single-context rule as Android).
- Shaders: HLSL SM2.0 subset, compiled at build time with `fxc /T ps_2_0`.
- Media: Media Foundation is Win7+ for H.264 decode. Use it for `_chr` and `_matte` video.
- Packaging: one installer per architecture, with the Visual C++ runtime bundled.

## Shared code
- Project format, lip-sync parsers, suffix validator, and pose maths are ported from the Kotlin modules. Keep the same file names and JSON keys so the two platforms read each other's files.
- Write the shared formats as a small C library (`forge-core`) with no platform calls. Android can call it through JNI later if that is easier than keeping two copies.

## Windows-only features (future)
- Multi-window editing: each project in its own window (Win32 child windows).
- Drag and drop files from Explorer.
- Pen pressure and tilt through WinTab on Win7.
- Hardware-accelerated export through Media Foundation.
- Optional higher texture limit (4096 and above) on cards that report it.

## Risks
- D3D9 has no compute shaders. Any effect that needs them must run on the CPU or be dropped on Win7.
- Win7 has no built-in WebView2. Do not depend on it.
- Driver quality on old Intel GPUs varies. Ship a fallback path that draws in software if device creation fails.

## Milestones (proposed)
1. W1: Window, D3D9 device, clear colour, resize handling on Win7 and Win10.
2. W2: Textured quads and image layers (port of Android M2).
3. W3: Shared format library (`forge-core`) with the same tests as Android M1.
4. W4: Head socket with Media Foundation decode.
5. W5: Canvas and Ink with raw-input stylus.
6. W6: Installer, Win7 test pass on real hardware.
