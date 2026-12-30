# Head Studio: handover (phase two: icons, finishing & export built)

Single-file app: `head-studio.html`. Built by `build.py` from `head-studio-src/`:
`app.js` (logic), `markup.py` (DOM), `studio.css` (layout), `library/mouth-9dof.svg` (mouth library v1).

## Status
- Built: sheet loading (front and back), auto grid (alpha gutters, equal-thirds fallback), 9-DOF cross sheet, static head, horizontal and vertical strips with centre frame and stop limits.
- Built: ball controller (drag sets yaw and pitch; release writes a key), back-head flip, keyframes with interpolation, timeline (scrub, zoom with ctrl or alt plus wheel, frames or seconds).
- Built: mouth from the SVG library or a PNG set, offset and scale and follow-head, lip-alone anchor (crop crosshair), back-head hide or swap.
- Built: per-shape virtual warp (four corners, symmetric option), eye blinker (squash, mirror), onion skin, nodder tests (no = yaw, yes = pitch).
- Built: lip import (Moho and Papagayo `.dat`, Rhubarb `.tsv`/`.txt`), project save and open (JSON with embedded images).
- Built (phase two): Lucide icons across topbar, tabs, actions and transport (`HEAD_ICONS` injected for dynamic Play/Pause).
- Built (phase two): per-character finishing step (brightness, contrast, saturation, optional tint via `source-atop` preserving alpha transparency; backward-compatible default on old `.headstudio.json` files).
- Built (phase two): **Export** tab enabled — zero-dependency offline `.zip` writer (CRC32 + STORE) for **PNG Sequence (.zip)**, **Current Frame (.png)**, and **Video (.webm)**, with transparent or solid-colour backgrounds (green/blue/dark/white swatches), resolution presets or custom size, selected or composited all-character scope, frame range, filename prefix, zero-padding, progress bar, and Cancel.
- Built (phase two): wider 18px touch hitbox on sheet grid lines + `pointercancel` cleanup on all canvases.

## Sheet rules
- Cross sheet: 3 columns by 3 rows. Cell index = row*3 + col. Row 0 is top (pitch up), column 0 is left (yaw left).
- Strips: equal divisions. The front frame index is `centre`. Stop limits clamp how far the pose can move.
- File names are not read by the app.

## Pose maths
- `yaw`, `pitch` in [-1, 1]. Positive pitch = up.
- Grid: `col = round(yaw+1)`, `row = round(1-pitch)`.
- Strip: `v` clamped to `[stopLo, stopHi]`; `idx = v>=0 ? c+round(v*(n-1-c)) : c+round(v*c)`.

## Mouth and lip data
- Moho letters: A=MBP, B=etc, C=E, D=AI, E=O, F=U, G=FV, H=L, X=rest. Papagayo and Preston names are used directly.
- Moho frames: numbering starts at 1 if the first frame is 1, otherwise 0.
- Rhubarb: `time<TAB>shape`, time in seconds converted to frames at the project fps.

## Open questions (for Victory)
- **Resolved — "biker UI guide":** typo error that was sent along; Victory will discuss it with the other agent AI. No feature planned from this phrase.
- **Resolved — "matte-choker":** describes an **Export** mode where rendered items are drawn as a **white mask** and the background becomes **black** (alpha/luma matte pass) for cleaner VFX background removal. *(Planned for the next Head Studio pass; not yet implemented.)*
- **Resolved — "grass and foliage note":** out of scope for Head Studio — belongs to the main **Android app**, where a full-featured animation multimedia utility build will be developed separately.
- Back-head policy: default hides the front mouth on the back (`backMode: hide`); "swap" shows a back mouth at its own offset.

## Testing notes
- Build syntax checked (`node --check` on `.build-check-head.mjs`) and pure-JS ZIP writer CRC32 verified.
- Still to test on real art and devices: artist turn sheets, warp/blink visuals, phone touch gestures, and WebM codec output in target browsers.
