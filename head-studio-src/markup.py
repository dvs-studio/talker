"""Markup for head-studio.html. Phase two: Lucide icons + Export (PNG sequence zip, single PNG, WebM video) + per-character finishing."""

def build(ic):
    def btn(i, label, cls="", icon=None, attrs=""):
        svg = ic(icon) if icon else ""
        return f'<button type="button" class="btn {cls}" id="{i}" {attrs}>{svg}<span>{label}</span></button>'
    def tab(p, label, icon, disabled=False):
        return f'<button type="button" data-panel="{p}" aria-selected="false"{" disabled" if disabled else ""}>{ic(icon)}<span>{label}</span></button>'
    def fld(label, inner):
        return f'<div class="field"><label>{label}</label>{inner}</div>'
    def num(i, label, val, step="0.01", lo=None, hi=None):
        mm = (f' min="{lo}"' if lo is not None else "") + (f' max="{hi}"' if hi is not None else "")
        return fld(label, f'<input class="input" type="number" id="{i}" value="{val}" step="{step}"{mm}>')
    def sel(i, opts, label):
        return fld(label, f'<select class="select" id="{i}">' + "".join(f'<option value="{v}">{t}</option>' for v, t in opts) + "</select>")
    def rng(i, label, val, lo, hi, step, readout_id):
        return f'<div class="field"><label for="{i}"><span>{label}</span><span class="mono" id="{readout_id}">{val}</span></label><input type="range" id="{i}" min="{lo}" max="{hi}" step="{step}" value="{val}"></div>'
    def chk(i, label, checked=False):
        return f'<label class="check"><input type="checkbox" id="{i}"{" checked" if checked else ""}> <span>{label}</span></label>'
    def sec(name, body, hidden=True):
        return f'<section data-sec="{name}"{" hidden" if hidden else ""}>{body}</section>'

    chars = sec("chars",
        '<div class="block"><h3>Characters</h3>'
        '<div class="row2">' + btn("addChar", "Add character", "btn-primary", "user-plus") + btn("delChar", "Remove", "", "trash-2") + "</div>"
        + fld("Name", '<input class="input" id="charName" placeholder="e.g. Alex">') + '<div class="list" id="charList"></div></div>'
        + '<div class="block"><h3>Heads</h3>'
        + sel("headType", [("grid9", "9-DOF cross sheet (3x3)"), ("static", "Static head (no keys)"), ("strip-h", "Horizontal strip (360 side)"), ("strip-v", "Vertical strip (up and down)")], "Type")
        + '<div class="row2">' + btn("addHead", "Add head", "btn-primary", "circle-plus") + btn("delHead", "Remove head", "", "trash-2") + "</div>"
        + '<div class="list" id="headList"></div></div>'
        + '<div class="block"><h3>Sheet</h3>'
        + '<div class="row2">' + btn("loadSheet", "Front sheet", "", "image") + btn("loadBack", "Back sheet", "", "flip-horizontal-2") + "</div>"
        + '<p class="note" id="sheetNote">A cross sheet is 3 columns by 3 rows. Name the file for its pose if you like; the app does not read names.</p>'
        + '<div class="row2">' + num("stripCount", "Frames in strip", 5, "1", 3, 15) + num("stripCentre", "Front frame (index)", 2, "1", 0, 14) + "</div>"
        + '<div class="row2">' + num("stopLo", "Stop left (-1 to 0)", -1, "0.05", -1, 0) + num("stopHi", "Stop right (0 to 1)", 1, "0.05", 0, 1) + "</div>"
        + '<div class="row2">' + btn("autoGrid", "Auto grid", "", "scan") + btn("resetGrid", "Equal thirds", "", "grid-3x3") + "</div>"
        + '<canvas class="sheetCv" id="sheetCv" width="300" height="300"></canvas>'
        + chk("keyOn", "Remove sheet background (for sheets without transparency)")
        + '<div class="row2">' + fld("Background colour", '<input type="color" id="keyColour" value="#ffffff" class="input">') + rng("keyTol", "Tolerance", 24, 0, 128, 1, "valKeyTol") + "</div>"
        + btn("keyPick", "Use the corner colour", "", "pipette")
        + '<p class="note">Drag the yellow lines to adjust. Choose the 9-crop tool to set each cell\'s centre crosshair.</p>'
        + '<div class="row2">' + btn("toolLines", "Grid lines", "", "move") + btn("toolCrop", "9-crop tool", "", "crosshair") + "</div>"
        + '<canvas class="cropCv" id="cropCv" width="300" height="300"></canvas>'
        + '<p class="note" id="cropNote"></p></div>')
    mouth = sec("mouth",
        '<div class="block"><h3>Mouth</h3>'
        + sel("mouthMode", [("svg", "Built-in SVG library"), ("png", "Floating PNG set")], "Source")
        + btn("loadMouth", "Load PNG set (AI, E, O, ...)", "", "file-up")
        + '<p class="note" id="mouthNote"></p>'
        + '<div class="row2">' + num("mouthX", "Offset X (head widths)", 0, "0.01") + num("mouthY", "Offset Y (head heights)", 0, "0.01") + "</div>"
        + '<div class="row2">' + num("mouthScale", "Size", 1, "0.05", 0.1, 4) + num("mouthMove", "Follows head (0 to 1)", 0.15, "0.01", 0, 1) + "</div>"
        + chk("lipAlone", "Lip-alone layer: anchor mouth to the crop crosshair") + "</div>"
        + '<div class="block"><h3>Back head</h3>'
        + sel("backMode", [("hide", "Hide mouth on back"), ("swap", "Show back mouth at its own offset")], "Mouth on back")
        + '<div class="row2">' + num("backX", "Back X", 0, "0.01") + num("backY", "Back Y", 0, "0.01") + "</div></div>")
    warp = sec("warp",
        '<div class="block"><h3>Virtual warp (per mouth shape)</h3>'
        + '<p class="note">Moves the mouth\'s four corners, stored per shape. Image layers under it stay untouched.</p>'
        + sel("warpShape", [(s, s) for s in ["rest", "AI", "E", "O", "U", "WQ", "FV", "L", "MBP", "etc"]], "Shape")
        + '<div class="row2">' + num("wTLx", "Top left X", 0, "0.01") + num("wTLy", "Top left Y", 0, "0.01") + num("wTRx", "Top right X", 0, "0.01") + num("wTRy", "Top right Y", 0, "0.01")
        + num("wBLx", "Bottom left X", 0, "0.01") + num("wBLy", "Bottom left Y", 0, "0.01") + num("wBRx", "Bottom right X", 0, "0.01") + num("wBRy", "Bottom right Y", 0, "0.01") + "</div>"
        + chk("wSym", "Symmetric: mirror the left-right change", True) + "</div>")
    blink = sec("blink",
        '<div class="block"><h3>Eye blinker</h3>'
        + '<p class="note">Set the eye box on the sheet cell (0 to 1 of the cell). Blinks squash that box to a line.</p>'
        + '<div class="row2">' + num("eyeX", "Box X", 0.6, "0.01") + num("eyeY", "Box Y", 0.35, "0.01") + num("eyeW", "Box width", 0.12, "0.01") + num("eyeH", "Box height", 0.1, "0.01") + "</div>"
        + '<div class="row2">' + num("eyeAx", "Mirror anchor X", 0.5, "0.01") + chk("eyeMirror", "Mirror the eye", True) + "</div>"
        + '<div class="row2">' + fld("Skin colour", '<input type="color" id="eyeSkin" value="#e8b899" class="input">') + num("blinkLen", "Blink length (frames)", 4, "1", 2, 30) + "</div>"
        + '<div class="row2">' + btn("addBlink", "Blink at playhead", "btn-primary", "eye-off") + btn("clearBlinks", "Clear blinks", "", "trash-2") + "</div></div>")
    lips = sec("lips",
        '<div class="block"><h3>Lip sync import</h3>'
        + '<p class="note">Moho (.dat), Papagayo (.dat, MOHO) or Rhubarb (.tsv/.txt). The file loads into the selected character.</p>'
        + '<div class="row2">' + btn("loadLips", "Import lip file", "btn-primary", "file-up") + btn("clearLips", "Clear lips", "", "trash-2") + "</div>"
        + '<p class="note" id="lipNote"></p></div>'
        + '<div class="block"><h3>Onion skin and tests</h3>'
        + chk("onion", "Onion skin (previous and next key)") + '<div class="row2">' + btn("nodNo", "Test: no", "", "flip-horizontal-2") + btn("nodYes", "Test: yes", "", "refresh-cw") + "</div></div>")
    exp = sec("export",
        '<div class="block"><h3>Finishing look (per character)</h3>'
        + '<p class="note" id="finCharNote">Adjusts brightness, contrast, saturation and optional colour tint on stage and export.</p>'
        + rng("finBright", "Brightness", 1, 0.4, 1.8, 0.05, "valFinBright")
        + rng("finContrast", "Contrast", 1, 0.4, 1.8, 0.05, "valFinContrast")
        + rng("finSat", "Saturation", 1, 0, 2, 0.05, "valFinSat")
        + '<div class="row2">' + fld("Tint colour", '<input type="color" id="finTint" value="#ffaa55" class="input">')
        + rng("finTintAmt", "Tint strength", 0, 0, 0.6, 0.02, "valFinTintAmt") + "</div>"
        + btn("btnFinReset", "Reset character look", "", "rotate-ccw") + "</div>"
        + '<div class="block"><h3>Matte (white on black)</h3>'
        + '<p class="note">A matte is white where your heads are and black elsewhere, for cutting out backgrounds in VFX tools.</p>'
        + sel("expPass", [("colour", "Colour only"), ("matte", "Matte only"), ("both", "Colour and matte")], "Export")
        + rng("matChoke", "Choke", 0, -20, 20, 1, "valChoke")
        + rng("matFeather", "Feather", 0, 0, 20, 1, "valFeather")
        + chk("matHard", "Hard edge (pure black and white before choke)")
        + '<div id="matLevelRow" hidden>' + rng("matLevel", "Hard edge cut-off", 128, 1, 254, 1, "valLevel") + "</div>"
        + chk("matInvert", "Invert (black heads on white)") + chk("matPreview", "Show the matte on the stage") + "</div>"
        + '<div class="block"><h3>Export settings</h3>'
        + sel("expScope", [("selected", "Selected character"), ("all", "All characters (composited)")], "Characters")
        + sel("expBgMode", [("transparent", "Transparent (alpha)"), ("solid", "Solid colour")], "Background")
        + '<div class="bg-row" id="expBgColorWrap">'
        + fld("Background colour", '<input type="color" id="expBgColor" value="#00b140" class="input">')
        + '<div class="swatches" role="group" aria-label="Quick background colours">'
        + '<button type="button" class="swatch" data-bg="#00b140" title="Green screen" style="background:#00b140"></button>'
        + '<button type="button" class="swatch" data-bg="#0052cc" title="Blue screen" style="background:#0052cc"></button>'
        + '<button type="button" class="swatch" data-bg="#12151c" title="Dark studio" style="background:#12151c"></button>'
        + '<button type="button" class="swatch" data-bg="#ffffff" title="White" style="background:#ffffff"></button>'
        + "</div></div>"
        + sel("expRes", [("512x512", "512 x 512 (Square)"), ("720x720", "720 x 720 (Square HD)"), ("1024x1024", "1024 x 1024 (Crisp)"), ("1280x720", "1280 x 720 (HD)"), ("1920x1080", "1920 x 1080 (Full HD)"), ("custom", "Custom size")], "Resolution")
        + '<div class="row2" id="expCustomRes" hidden>' + num("expW", "Width (px)", 720, "1", 64, 4096) + num("expH", "Height (px)", 720, "1", 64, 4096) + "</div>"
        + '<div class="row2">' + num("expStart", "Start frame", 0, "1", 0) + num("expEnd", "End frame", 48, "1", 0) + "</div>"
        + '<div class="row2">' + fld("Filename prefix", '<input class="input" id="expPrefix" value="head">') + num("expPad", "Digits", 4, "1", 2, 6) + "</div>"
        + btn("expUseRange", "Use full timeline range", "", "layers") + "</div>"
        + '<div class="block"><h3>Render and download</h3>'
        + btn("exportBtn", "Export PNG Sequence (.zip)", "btn-primary", "archive")
        + '<div class="row2">' + btn("exportFrameBtn", "Current PNG", "", "image-down") + btn("exportWebmBtn", "Video (.webm)", "", "film") + "</div>"
        + '<div class="exp-progress" id="expProgress" hidden>'
        + '<div class="exp-prog-bar"><div class="exp-prog-fill" id="expProgFill"></div></div>'
        + '<div class="exp-prog-row"><span id="expProgText">Preparing…</span>' + btn("btnExpCancel", "Cancel", "btn-danger", "x") + "</div>"
        + "</div>"
        + '<p class="note">PNG sequences are zipped offline in your browser with no quality loss. Video (.webm) renders in real time — keep this tab open.</p></div>', True)

    AUTHOR_ICON = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4IiB3aWR0aD0iMTI4IiBoZWlnaHQ9IjEyOCI+CiAgPGNpcmNsZSBjeD0iNjQiIGN5PSI0NiIgcj0iMjQiIGZpbGw9IiNkOGRlZWEiIGZpbGwtb3BhY2l0eT0iMC45MiIvPgogIDxwYXRoIGQ9Ik0yMiAxMDhjMi0yMiAyMC0zNiA0Mi0zNnM0MCAxNCA0MiAzNiIgZmlsbD0iI2Q4ZGVlYSIgZmlsbC1vcGFjaXR5PSIwLjkyIi8+Cjwvc3ZnPg=="
    about = sec("about",
        '<div class="block"><h3>Developer</h3>'
        f'<div class="about-card"><div class="author-avatar-wrap"><img class="author-avatar" id="authorAvatar" alt="Victory Ukpong" src="{AUTHOR_ICON}"></div>'
        '<h3 class="author-name">Victory Ukpong</h3>'
        '<p class="author-bio" id="authorBio">“A local-first 2D head-turn studio for sheet slicing, pose keyframes, mouth rigs, blinks, matte masks, and frame sequence export.”</p></div></div>'
        + '<div class="block"><h3>Licences</h3>'
        '<div class="license-block" aria-describedby="licenseTooltip"><p class="license-notice">This application includes third-party open-source software and assets. Their full licence texts are reproduced below.</p><details class="license-full"><summary>Full licence texts</summary><pre id="licenseFullText" class="license-full-text" aria-label="Full third-party licence text">Loading licence text…</pre></details>'
        '<div class="license-links" id="licenseLinks">'
        + "".join(f'<a class="license-link" href="LICENSES.txt" target="_blank" rel="noopener" title="All included third-party software and assets are used under their respective licences. Click an acronym to view the full LICENSES.txt document.">{k}</a>' for k in ("ISC", "MIT", "OFL"))
        + '</div>'
        '<div class="license-tooltip" id="licenseTooltip" role="tooltip">All included third-party software and assets are used under their respective licences. Click an acronym to view the full LICENSES.txt document.</div>'
        '</div></div>', True)

    return f'''<div class="hs" id="app">
<header class="topbar">
  <span class="brand"><span class="brand-mark">{ic("smile")}</span><span>Head Studio</span></span>
  <input class="project-name" id="projName" value="Untitled head" aria-label="Project name">
  <span class="spacer"></span>
  <div class="ads-ctrl" id="adsCtrl"><label class="ads-switch" title="Show or hide ads"><input type="checkbox" id="adsToggle"><span>Ads</span></label><input type="url" class="ads-url" id="adsUrlInput" placeholder="Ad URL..." aria-label="Ad URL"></div>
  {btn("btnNew", "New", "", "file-plus")}
  {btn("btnOpen", "Open", "", "folder-open")}
  {btn("btnSave", "Save project", "btn-primary", "save")}
</header>
<div class="stage-wrap" id="stageWrap">
  <canvas id="stage"></canvas>
  <canvas id="ball" width="300" height="300" aria-label="Head ball controller"></canvas>
  <div class="hint" id="hint">Add a character, then load a head sheet from the Heads tab.</div>
</div>
<aside class="panel">
  {btn("panelClose", "Close panel", "panel-close", "x")}
  <nav class="tabs" id="tabs">{tab("chars", "Heads", "users")}{tab("mouth", "Mouth", "smile")}{tab("warp", "Warp", "wand-2")}{tab("blink", "Blink", "eye")}{tab("lips", "Lips", "file-up")}{tab("export", "Export", "download")}{tab("about", "About", "info")}</nav>
  <div class="pbody">{chars}{mouth}{warp}{blink}{lips}{exp}{about}</div>
</aside>
<div class="tl">
  <div class="transport">
    {btn("btnPlay", "Play", "btn-primary", "play")}{btn("btnStop", "Stop", "", "square")}
    {btn("btnPrevKey", "Prev key", "", "skip-back")}{btn("btnNextKey", "Next key", "", "skip-forward")}
    {btn("btnAddKey", "Key", "", "key")}{btn("btnDelKey", "Delete key", "", "trash-2")}{btn("btnBack", "Back head", "", "flip-horizontal-2")}
    <span class="timecode" id="time">0</span>
    <select class="select" id="fps" aria-label="Frame rate"><option>12</option><option>15</option><option selected>24</option><option>25</option><option>30</option><option>60</option></select>
    {btn("btnTime", "Frames", "", "clock")}
    {chk("loopOn", "Loop", True)}
    {btn("btnPanel", "Panel", "", "panel-right")}
  </div>
  <div class="tl-scroll" id="tlScroll"><div class="tl-space" id="tlSpace"><canvas id="tl"></canvas></div></div>
</div>
<div class="toasts" id="toasts" aria-live="polite"></div>
<aside class="ad-panel" id="adPanel" aria-label="Sponsored panel" aria-hidden="true"><div class="ad-panel-head"><span>Sponsored</span></div><iframe class="ad-frame" id="adFrame" title="Advertisement" sandbox="allow-scripts allow-same-origin" loading="lazy" tabindex="-1"></iframe></aside>
<input type="file" id="filePick" hidden>
</div>'''
