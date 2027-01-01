# Head Studio: handover (v3.5)

Single-file app: `head-studio.html`. Built by `build.py` from `head-studio-src/`:
`matte.js` (pixel maths), `app.js` (logic), `markup.py` (DOM), `studio.css` (layout), `library/mouth-9dof.svg` (mouth library v1).

## Features
- Sheets: front and back; 9-DOF cross sheet, static head, horizontal and vertical strips with centre frame and stop limits; auto grid; background removal for sheets without transparency.
- Animation: ball controller, back-head flip, keyframes with interpolation, onion skin, yes/no tests.
- Mouth: SVG library or PNG set, offset, scale, follow-head, lip-alone anchor, per-shape four-corner warp. Eye blinker.
- Lip import: Moho and Papagayo `.dat`, Rhubarb `.tsv`/`.txt`.
- Finishing per character: brightness, contrast, saturation, tint.
- Export: PNG sequence (`.zip`), Current PNG, WebM; transparent or solid background; colour, matte or both.
- Project save and open (`.headstudio.json`, pictures embedded), autosave in the browser.

## Matte (white mask on black)
- Made from the transparency of the rendered frame, so it lines up with the colour pass.
- Controls: choke (-20 to 20 px at export size; positive shrinks), feather, hard edge with cut-off, invert, stage preview.
- A sheet with a solid background gives a rectangular matte; the app warns. Use *Heads > Remove sheet background*.
- "Both" puts `colour/` and `matte/` folders in the ZIP; matte files are named `prefix_matte_0001.png`.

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

## Decisions
- "matte-choker" meant the matte export above (built). "biker UI guide" was a typo. "Grass and foliage" belongs to the Android app.
- Back head hides the front mouth by default; "swap" shows a back mouth at its own offset.

## Still to test
Artist turn sheets, warp and blink visuals on real art, phone touch gestures on a device, WebM in other browsers.
