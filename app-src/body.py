# Generates the <body> markup. ic("name") inlines a Lucide icon.
def build(ic):
    def group(key, icon, title, body, open_=False, extra=""):
        return f'<details class="group" data-group="{key}"{" open" if open_ else ""}><summary>{ic(icon)}<span>{title}</span>{extra}{ic("chevron-right","chev")}</summary><div class="group-body">{body}</div></details>'
    def btn(id_, label="", icon=None, cls="", title="", attrs=""):
        t = f' title="{title}" aria-label="{title}"' if title else ""
        c = "btn " + cls + (" btn-icon" if not label else "")
        return f'<button type="button" class="{c}" id="{id_}"{t} {attrs}>{ic(icon) if icon else ""}{label}</button>'
    def rng(id_, label, mn, mx, step, val, out, shown):
        return f'<div class="field"><label for="{id_}">{label}<span class="mono" id="{out}">{shown}</span></label><input id="{id_}" type="range" min="{mn}" max="{mx}" step="{step}" value="{val}"></div>'
    def sel(id_, label, opts, cur=None):
        o = "".join(f'<option value="{v}"{" selected" if v==cur else ""}>{t}</option>' for v,t in opts)
        lab = f'<label for="{id_}">{label}</label>' if label else ""
        al = "" if label else f' aria-label="{id_}"'
        return f'<div class="field">{lab}<select id="{id_}" class="select"{al}>{o}</select></div>'
    def pane(name, title, body):
        return f'<section class="pane" id="panel-{name}" role="tabpanel" aria-label="{title}" hidden>{body}</section>'

    cast = pane("cast", "Cast",
        group("cast-list", "users", "Characters", f'<div class="list" id="charList"></div><div class="row">{btn("btnAddChar","Add","user-plus")}{btn("btnDupChar","Duplicate","copy")}{btn("btnRemoveChar","Remove","trash-2","btn-danger")}</div>', True)
      + group("cast-look", "palette", "Appearance",
          '<div class="field"><label for="charNameInput">Name</label><input id="charNameInput" class="input" maxlength="40"></div>'
          + sel("charLook","Artwork",[("alex","Illustrated A"),("maya","Illustrated B"),("vector","Vector (uses the colours below)")])
          + '<div class="grid3"><div class="field"><label for="charSkinColor">Skin</label><input id="charSkinColor" type="color"></div><div class="field"><label for="charHairColor">Hair</label><input id="charHairColor" type="color"></div><div class="field"><label for="charShirtColor">Outfit / track</label><input id="charShirtColor" type="color"></div></div>', True)
      + group("cast-mouth", "move", "Mouth placement and blinking", '<div class="grid2">'
          + rng("charMouthScale","Size",0.5,1.8,0.02,1,"valMouthScale","1.00")
          + rng("charBlinkSec","Blink every (s)",1.2,8,0.2,3.4,"valBlinkSec","3.4")
          + rng("charMouthX","Offset X",-60,60,1,0,"valMouthX","0")
          + rng("charMouthY","Offset Y",-40,110,1,52,"valMouthY","52") + '</div>')
      + group("cast-art", "image", "Custom mouth artwork", f'<p class="note" id="charAssetStatus"></p><div class="row">{btn("btnLoadCharFolder","Load PNG folder","folder-open")}{btn("btnLoadAllFolder","Use for everyone","users")}{btn("btnResetSamplePng","Reset","rotate-ccw")}</div><p class="note">File names: AI, E, O, U, WQ, FV, L, MBP, etc, rest. Optional head and blink images.</p>'))

    script = pane("script", "Script",
        group("script-main", "file-pen-line", "Dialogue script",
          '<textarea id="controlScriptInput" class="textarea code" spellcheck="false" placeholder="{Alex} [s=0.2-E=3.4] &lt;laugh&gt; Welcome back to the studio!"></textarea>'
          f'<div class="row">{btn("btnParseControlScript","Apply script","check","btn-primary")}{btn("btnOpenScriptWizard","Line builder","wand-sparkles")}{btn("btnSyncScriptFromLines","Reload","refresh-cw",title="Clear saved data and reload the built-in Alex and Maya sample")}</div>'
          '<p class="note">One line per cue: <span class="mono">{Name} [s=0.5-E=3.2] &lt;sigh&gt; words</span>. Tags: laugh, chuckle, sigh, gasp, cough, pause, whisper, shout. Bare numbers follow the seconds/frames switch.</p>', True)
      + group("script-lines", "list", "Lines", f'<div class="list" id="scriptList"></div><div class="row">{btn("btnAddSentence","Add line at playhead","plus")}{btn("btnAlignScript","Re-align mouths","refresh-cw")}</div>', True)
      + group("script-words", "spell-check", "Pronunciation", f'<p class="note" id="lexStatus"></p>{btn("btnOpenWordWizard","Edit a word","spell-check","btn-block")}', extra='<span class="tag" id="unknownTag" hidden></span>')
      + group("script-reading", "book-open", "Clean reading copy", f'<div class="card reading" id="afterScriptView"></div><div class="row">{btn("btnCopyAfterScript","Copy","clipboard")}</div>')
      + group("script-subs", "captions", "Subtitles",
          sel("subtitleFormatSelect","Format",[("srt","SubRip (.srt)"),("vtt","WebVTT (.vtt)"),("ass","ASS / SSA (.ass)"),("lrc","Lyrics (.lrc)"),("sbv","YouTube (.sbv)"),("sub","MicroDVD (.sub)"),("ttml","TTML (.ttml)"),("txt","Transcript (.txt)"),("json","JSON (.json)")])
          + f'<div class="row">{btn("btnOpenSubtitleImport","Import","upload")}{btn("btnExportSubtitles","Export","download")}</div><span class="note mono" id="subtitleDetectedBadge"></span>')
      + group("script-whisper", "mic-vocal", "Transcribe audio (PC)", '<div id="speechPanel"></div>'))

    voice = pane("voice", "Voice",
        '<div class="group-body" style="padding-top:10px"><div class="seg full" role="group" aria-label="Voice engine">'
        f'<button type="button" id="btnEngineBuiltin" aria-pressed="true">{ic("cpu")}Built-in</button><button type="button" id="btnEngineOs" aria-pressed="false">{ic("monitor-speaker")}Device voices</button></div></div>'
      + '<div id="builtinTtsPanel">'
      + group("voice-bi-cast", "speech", "Character voices", '<div class="list" id="biVoiceList"></div>', True)
      + group("voice-bi-gen", "sparkles", "Generate speech",
          sel("ttsTiming","Timing",[("fit","Fit each line into its cue"),("natural","Natural pace, move later cues")])
          + f'{btn("btnBakeTts","Generate all lines","sparkles","btn-primary btn-block")}<p class="note">Works offline. Speech, mouth shapes and word timing come from the same data, so they stay in step. Undo restores the previous audio.</p>', True)
      + group("voice-bi-insert", "text-cursor-input", "Insert or replace a section",
          '<div class="field"><label for="ttsInsertText">Text to speak</label><input id="ttsInsertText" class="input" placeholder="Words or &lt;laugh&gt;"></div>'
          '<div class="grid2"><div class="field"><label for="ttsStartInput">Insert at (<span id="ttsStartUnitLbl">s</span>)</label><input id="ttsStartInput" class="input mono" type="number" step="0.05" min="0" value="0"></div>'
          f'<div class="field" style="justify-content:flex-end">{btn("btnTtsUsePlayhead","Use playhead","map-pin")}</div></div>'
          f'<div class="row">{btn("btnPreviewInsertBake","Preview insert","plus")}{btn("btnPreviewDubBake","Preview over selection","replace")}</div>'
          f'<div class="row between"><span class="note mono" id="dubClipStatus">No audio clip: the selection is replaced with speech</span></div><div class="row">{btn("btnLoadDubAudio","Load your own clip","file-audio")}{btn("btnClearDubAudio","Clear","x",attrs="disabled")}</div>')
      + '</div><div id="osTtsPanel" hidden>'
      + group("voice-os-cast", "speech", "Character voices", f'<p class="note" id="osVoiceCountNote"></p><div class="list" id="osVoiceList"></div><div class="row">{btn("btnRefreshOsVoices","Refresh voices","refresh-cw")}</div>', True)
      + group("voice-os-sync", "timer", "1. Sync mouths to the voice",
          f'<p class="note">Reads every line aloud, times it, and moves cues and mouth shapes to match. Nothing is recorded, so it needs no permissions.</p>{btn("btnSyncOs","Measure and sync","timer","btn-primary btn-block")}'
          '<label class="check"><input type="checkbox" id="chkLiveVoice"><span>Speak lines during playback<small>The device voice talks in time with the playhead.</small></span></label>', True)
      + group("voice-os-rec", "mic", "2. Record the voice onto the timeline",
          '<div class="seg full" role="group" aria-label="Recording source"><button type="button" id="btnSourceSystem" aria-pressed="true">System audio</button><button type="button" id="btnSourceMic" aria-pressed="false">Microphone</button></div>'
          '<div class="callout">' + ic("info") + '<span id="osSourceHelp"></span></div>'
          f'<div class="row">{btn("btnRecordAll","Record all lines","circle-dot","btn-primary")}</div>')
      + group("voice-os-import", "file-up", "3. Import your own recording",
          f'<p class="note">Works on any device. Start your phone or PC recorder, press <b>Read all aloud</b>, stop the recorder, then import that file. It is split at the pauses, one piece per line.</p><div class="row">{btn("btnReadAloud","Read all aloud","play")}{btn("btnImportTake","Import recording","upload")}</div>')
      + group("voice-os-takes", "list-music", "Recorded takes", f'<div class="list" id="takeList"></div><label class="check"><input type="checkbox" id="chkFitTakes" checked><span>Tighten long takes to fit their cue<small>Up to 1.35x, without changing pitch.</small></span></label>{btn("btnPlaceTakes","Place takes on timeline","arrow-down-to-line","btn-primary btn-block",attrs="disabled")}', True, '<span class="tag" id="takeTag">0</span>')
      + '</div>'
      + group("voice-fx", "sliders-horizontal", "Voice changer (current audio)",
          sel("ttsPreset","Preset",[("natural","Natural"),("baritone","Warm baritone"),("alto","Bright alto"),("deep","Deep bass"),("helium","Helium"),("robot","Robot"),("radio","Radio"),("whisper","Thin whisper")])
          + '<div class="grid2">' + rng("ttsSpeed","Speed",0.5,2,0.05,1,"valTtsSpeed","1.00×") + rng("ttsPitch","Pitch",-12,12,1,0,"valTtsPitch","0 st")
          + rng("ttsFormant","Tone",0.65,1.55,0.05,1,"valTtsFormant","1.00×") + rng("ttsModDepth","Modulation",0,100,5,0,"valTtsModDepth","0%") + rng("ttsDrive","Drive",0,100,5,0,"valTtsDrive","0%") + '</div>'
          + btn("btnModulateAudio","Apply to current audio","wand-sparkles","btn-block"))
      + group("voice-session", "hard-drive-download", "Session audio", f'<span class="note mono" id="sessionAudioStatus">Nothing generated yet</span><div class="row">{btn("btnSaveSessionWav","Save WAV","download",attrs="disabled")}{btn("btnClearSessionAudio","Release","trash-2",attrs="disabled")}</div>'))

    shapes = pane("shapes", "Mouth shapes",
        group("shapes-palette", "smile", "The 10 shapes", '<p class="note">Tap a shape to assign it to the selected block on the timeline.</p><div class="viseme-grid" id="visemePalette"></div>', True)
      + group("shapes-guide", "info", "Which sounds use which shape", '<div class="list" id="shapeGuide"></div>'))

    export = pane("export", "Export",
        group("exp-data", "file-output", "Mouth data",
          sel("exportCharSelect","Character",[])
          + f'<div class="grid2">{btn("btnExportMohoDat","Moho .dat","download")}{btn("btnExportMohoTsv","Moho .tsv","download")}{btn("btnExportRhubarbDat","Rhubarb .dat","download")}{btn("btnExportRhubarbTsv","Rhubarb .tsv","download")}</div>'
          '<label class="check"><input type="checkbox" id="chkAiBlend"><span>Smooth blending<small>Weighted in-between frames, applied to exports only.</small></span></label>'
          + rng("blendWindowFrames","Blend window (frames)",1,6,1,2,"valBlendWin","2")
          + '<label class="check"><input type="checkbox" id="chkIntensityExport" checked><span>Include intensity levels</span></label><label class="check"><input type="checkbox" id="chkDedupExport" checked><span>Skip repeated keyframes</span></label>', True)
      + group("exp-video", "film", "Video",
          '<div class="grid2">' + sel("videoFormatSelect","Format",[("webm","WebM"),("mp4","MP4 if supported")]) + sel("videoResSelect","Size",[("1280x720","1280 × 720"),("1920x1080","1920 × 1080"),("854x480","854 × 480")]) + '</div>'
          + btn("btnExportVideo","Render and download","film","btn-primary btn-block")
          + '<div class="list" id="videoProgressWrap" hidden><div class="row between"><span class="note" id="videoProgressLabel"></span><span class="mono note" id="videoProgressPct">0%</span></div><div class="meter"><i id="videoProgressBar"></i></div></div><p class="note">Renders in real time. Keep this tab in front.</p>', True)
      + group("exp-blink", "eye", "Blink keyframes",
          '<div class="card"><div class="card-title">Single track (blink)</div>' + sel("blinkType1Case","Label",[("blink","blink"),("Blink","Blink"),("BLINK","BLINK")])
          + '<div class="grid2">' + rng("blink1Cadence","Every (s)",1.2,8,0.2,3.2,"valBlink1Cad","3.2") + rng("blink1Hold","Hold (frames)",1,8,1,3,"valBlink1Hold","3") + '</div>'
          + f'<div class="row">{btn("btnExpBlink1Dat",".dat")}{btn("btnExpBlink1Tsv",".tsv")}{btn("btnExpBlink1Json",".json")}</div></div>'
          + '<div class="card"><div class="card-title">Split eyes (blinkL + blinkR)</div><div class="grid2">' + rng("blink2Cadence","Every (s)",1.2,8,0.2,3.4,"valBlink2Cad","3.4") + rng("blink2Stagger","Stagger (ms)",0,120,5,25,"valBlink2Stag","25") + '</div>'
          + f'<div class="row">{btn("btnExpBlink2Dat",".dat")}{btn("btnExpBlink2Tsv",".tsv")}{btn("btnExpBlink2Json",".json")}</div></div>')
      + group("exp-project", "folder", "Project", f'<div class="grid2">{btn("btnExportPgo","Save .pgo","save")}{btn("btnLoadPgoExport","Open .pgo","folder-open")}{btn("btnDownloadSelfHtml","Save app copy","download")}{btn("btnResetDemo","Reset demo","rotate-ccw")}</div>{btn("btnRestoreSession","Restore last session","history","btn-block",attrs="disabled")}<p class="note">Refreshes start from the built-in sample. Use Restore last session to load your saved draft (script and timing, not audio).</p>'))

    def suite_card(href, icon, name, status, text, action):
        return (f'<div class="card"><div class="card-title">{ic(icon)}<span>{name}</span><span class="tag">{status}</span></div><p class="note">{text}</p>'
                f'<a class="btn btn-block" href="{href}" target="_blank" rel="noopener">{ic("external-link")}{action}</a></div>')
    studio = pane("studio", "Studio suite",
        group("suite-handoff", "audio-lines", "Audio handoff",
            f'<div class="grid2">{btn("btnBridgeSend","Send audio","send")}{btn("btnBridgeOpen","Bring back","upload")}</div>'
            '<input type="file" id="bridgeFileInput" accept=".json,.lsbridge" hidden>'
            '<p class="note">Send saves one file with this audio and the script timings. Import it in Audio Studio, edit, then use Send there and bring that file back here.</p>', True)
      + group("suite-apps", "layout-grid", "Companion apps",
            suite_card("audio-studio.html", "sliders-horizontal", "Audio Studio", "Ready", "Recording, multitrack editing, clean-up, voice effects, track export and subtitles.", "Open Audio Studio")
          + suite_card("head-studio.html", "smile", "Head Studio", "Ready", "Head turns, mouth import, blinks and warp, with PNG, WebM and white-on-black matte export.", "Open Head Studio")
          + '<p class="note">Keep these files in the same folder as this app. Links between local files may not work on some phones.</p>', True))

    AUTHOR_ICON = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4IiB3aWR0aD0iMTI4IiBoZWlnaHQ9IjEyOCI+CiAgPGNpcmNsZSBjeD0iNjQiIGN5PSI0NiIgcj0iMjQiIGZpbGw9IiNkOGRlZWEiIGZpbGwtb3BhY2l0eT0iMC45MiIvPgogIDxwYXRoIGQ9Ik0yMiAxMDhjMi0yMiAyMC0zNiA0Mi0zNnM0MCAxNCA0MiAzNiIgZmlsbD0iI2Q4ZGVlYSIgZmlsbC1vcGFjaXR5PSIwLjkyIi8+Cjwvc3ZnPg=="
    about = pane("about", "About",
        group("about-author", "user", "Developer",
            f'<div class="about-card"><div class="author-avatar-wrap"><img class="author-avatar" id="authorAvatar" alt="Victory Ukpong" src="{AUTHOR_ICON}"></div>'
            '<h3 class="author-name">Victory Ukpong</h3>'
            '<p class="author-bio" id="authorBio">“A local-first lip sync studio for scripting, voice timing, viseme editing, and animation-ready mouth exports.”</p></div>', True)
      + group("about-licences", "file-text", "Licences",
            '<div class="license-block" aria-describedby="licenseTooltip"><p class="license-notice">This application includes third-party open-source software and assets. Their full licence texts are reproduced below.</p><details class="license-full"><summary>Full licence texts</summary><pre id="licenseFullText" class="license-full-text" aria-label="Full third-party licence text">Loading licence text…</pre></details>'
            '<div class="license-links" id="licenseLinks">'
            + "".join(f'<a class="license-link" href="LICENSES.txt" target="_blank" rel="noopener" title="All included third-party software and assets are used under their respective licences. Click an acronym to view the full LICENSES.txt document.">{k}</a>' for k in ("BSD", "ISC", "MIT", "OFL"))
            + '</div>'
            '<div class="license-tooltip" id="licenseTooltip" role="tooltip">All included third-party software and assets are used under their respective licences. Click an acronym to view the full LICENSES.txt document.</div>'
            '</div>', True))

    inspector = (
        group("in-seg", "scan-line", "Selected mouth shape",
          '<p class="note" id="selectedSegSummary"></p><div class="viseme-grid" id="inspVisemes"></div>'
          + rng("segIntensity","Intensity",0.2,2,0.2,1,"valSegIntensity","1.0x")
          + '<div class="grid2"><div class="field"><label for="segStartInput">Start (s)</label><input id="segStartInput" class="input mono" type="number" step="0.01" min="0"></div><div class="field"><label for="segEndInput">End (s)</label><input id="segEndInput" class="input mono" type="number" step="0.01" min="0"></div></div>'
          + f'<div class="row">{btn("btnSplitSeg","Split","split")}{btn("btnDeleteSeg","Merge","merge")}{btn("btnMoveSegLeft","","arrow-left",title="Swap with previous shape")}{btn("btnMoveSegRight","","arrow-right",title="Swap with next shape")}</div>'
          + f'<div class="row">{btn("btnScaleDown","Shorter","minus")}{btn("btnScaleUp","Longer","plus")}</div>', True)
      + group("in-blink", "eye", "Blinks", f'<div class="row">{btn("btnBlinkNow","Blink now","eye")}</div><span class="label">Add a marker at the playhead</span><div class="row">{btn("btnMarkBlinkBoth","Both")}{btn("btnMarkBlinkL","Left")}{btn("btnMarkBlinkR","Right")}</div><div class="row between"><span class="note" id="manualBlinkCount">0 markers</span>{btn("btnClearBlinkMarks","Clear","trash-2")}</div>', True)
      + group("in-stage", "monitor", "Stage", sel("renderModeSelect","Mouth renderer",[("auto","Artwork, vector fallback"),("png","Artwork only"),("vector","Vector only")])
          + sel("backdropSelect","Backdrop",[("studio","Studio"),("green","Green screen"),("white","White"),("night","Night")])
          + '<label class="check"><input type="checkbox" id="chkGuides"><span>Alignment guides</span></label><label class="check"><input type="checkbox" id="chkNames" checked><span>Name plates</span></label>'))

    rail = "".join(f'<button type="button" class="rail-btn" role="tab" id="tab-{k}" aria-selected="false">{ic(i)}<span>{t}</span></button>' for k,t,i in
        [("cast","Cast","users"),("script","Script","file-text"),("voice","Voice","audio-lines"),("shapes","Shapes","smile"),("export","Export","file-output"),("studio","Suite","layout-grid"),("about","About","info")])

    def modal(id_, title, body):
        return f'<div class="modal" id="{id_}" role="dialog" aria-modal="true" aria-label="{title}"><div class="modal-card"><div class="row between"><h2>{title}</h2>{btn(id_+"Close","","x","btn-ghost",title="Close",attrs="data-close")}</div>{body}</div></div>'

    keys = [("Play / pause","Space or K"),("Step one frame","← → or J L"),("Go to start","Home"),("Undo / redo","Ctrl Z / Ctrl Y"),("Split selected shape","S"),("Select / edit / pan tool","1 2 3"),("Zoom timeline","Ctrl + wheel, or + and -"),("Scroll timeline","Wheel"),("Track height","Alt + wheel"),("Focus mode (hide panels)","F"),("Play a phrase, word or shape","Double-click it"),("Move or stretch a phrase or word","Edit tool, drag it or its end")]

    return f'''<div class="splash" id="splash">Loading pronunciation dictionary…</div>
<div class="app" id="app">
<header class="topbar">
  <div class="brand"><span class="brand-mark">{ic("audio-lines")}</span><span>Lip Sync Studio</span></div>
  <input class="project-name" id="projectName" aria-label="Project name">
  <div class="spacer"></div>
  <div class="top-group">
    {btn("btnOpenPgo",'<span class="wide-label">Open</span>',"folder-open","btn-ghost",title="Open .pgo project")}
    {btn("btnLoadAudio",'<span class="wide-label">Audio</span>',"file-audio","btn-ghost",title="Load an audio file")}
    <span class="top-sep"></span>
    {btn("btnUndo","","undo-2","btn-ghost",title="Undo (Ctrl+Z)")}{btn("btnRedo","","redo-2","btn-ghost",title="Redo (Ctrl+Y)")}
    <span class="top-sep"></span>
    {btn("btnHelp","","keyboard","btn-ghost hide-narrow",title="Shortcuts")}
    {btn("btnFocus","","maximize","btn-ghost hide-narrow",title="Focus mode (F)",attrs='aria-pressed="false"')}
    {btn("btnToggleInspector","","panel-right","btn-ghost",title="Show or hide the inspector",attrs='aria-pressed="true"')}
    <div class="ads-ctrl" id="adsCtrl"><label class="ads-switch" title="Show or hide ads"><input type="checkbox" id="adsToggle"><span>Ads</span></label><input type="url" class="ads-url" id="adsUrlInput" placeholder="Ad URL..." aria-label="Ad URL"></div>
    {btn("btnTopSavePgo",'<span class="hide-narrow">Save project</span>',"save","btn-primary",title="Save .pgo project")}
  </div>
</header>
<nav class="rail" role="tablist" aria-label="Sections">{rail}</nav>
<aside class="panel">
  <div class="pane-head"><h2 id="paneTitle">Cast</h2><div class="row">{btn("btnCollapseAll","","chevrons-down-up","btn-ghost",title="Collapse or expand all groups")}{btn("btnClosePanel","","panel-left-close","btn-ghost",title="Hide panel")}</div></div>
  <div class="busy" id="osBusy" hidden><span id="osBusyText" role="status"></span>{btn("btnCancelOsCapture","Stop","square","btn-danger")}</div>
  <div class="pane-body">{cast}{script}{voice}{shapes}{export}{studio}{about}</div>
</aside>
<main class="stage">
  <div class="stage-bar"><span class="stage-meta" id="stageMeta"></span><span class="spacer"></span>{btn("btnAddCharStage","Character","user-plus","btn-ghost")}</div>
  <div class="stage-view"><canvas id="stageCanvas" width="1280" height="720" aria-label="Animation stage"></canvas></div>
</main>
<aside class="inspector"><div class="pane-head"><h2>Inspector</h2>{btn("btnCloseInspector","","x","btn-ghost",title="Hide inspector")}</div><div class="pane-body">{inspector}</div></aside>
<section class="dock" id="dock" aria-label="Timeline">
  <div class="resizer" id="dockResizer" role="separator" aria-label="Resize timeline" aria-orientation="horizontal"></div>
  <div class="bar">
    {btn("btnStop","","square",title="Stop (Home)")}{btn("btnPrevFrame","","chevron-left",title="Previous frame")}
    {btn("btnPlayPause","","play","btn-primary play-btn",title="Play or pause (Space)")}
    {btn("btnNextFrame","","chevron-right",title="Next frame")}{btn("btnLoop","","repeat",title="Loop playback",attrs='aria-pressed="false"')}
    <span class="timecode" id="timecodeDisplay"></span>
    <select id="fpsSelect" class="select mono" style="width:auto" aria-label="Frame rate"><option value="12">12 fps</option><option value="15">15 fps</option><option value="24" selected>24 fps</option><option value="25">25 fps</option><option value="30">30 fps</option><option value="60">60 fps</option></select>
    <button type="button" class="btn mono" id="btnToggleTimeUnit" title="Switch between seconds and frames">sec</button>
    <span class="spacer"></span>
    {btn("btnReprocessAudio",'<span class="wide-label">Re-align audio</span>',"refresh-cw",title="Load new audio and re-align")}
    {btn("btnToggleDock","","chevrons-down",title="Collapse or expand the timeline")}
  </div>
  <div class="toolbar bar">
    <div class="seg" role="group" aria-label="Timeline tool">
      <button type="button" id="toolSelect" aria-pressed="true" title="Select and play (1)">{ic("mouse-pointer-2")}Select</button>
      <button type="button" id="toolEdit" aria-pressed="false" title="Move, resize and reorder phrases, words and shapes (2)">{ic("pencil")}Edit</button>
      <button type="button" id="toolPan" aria-pressed="false" title="Drag to scroll (3)">{ic("hand")}Pan</button>
    </div>
    {btn("btnPlaySelection","Play selection","play",attrs="disabled")}{btn("btnLoopSelection","","repeat-1",title="Loop the selection",attrs='aria-pressed="false"')}
    {btn("btnEditShape","Shape","smile",attrs="disabled")}{btn("btnSnap","","magnet",title="Snap to frames",attrs='aria-pressed="true"')}
    <span class="readout" id="selectionReadout"></span>
    <span class="spacer"></span>
    <span class="zoom" title="Time zoom">{ic("move-horizontal")}{btn("btnZoomOut","","minus","btn-ghost",title="Zoom out")}<input type="range" id="hZoomSlider" min="20" max="700" step="2" value="140" aria-label="Time zoom">{btn("btnZoomIn","","plus","btn-ghost",title="Zoom in")}{btn("btnZoomFit","Fit")}</span>
    <span class="zoom" title="Track height">{ic("move-vertical")}<input type="range" id="vZoomSlider" min="0.65" max="2.2" step="0.05" value="1" aria-label="Track height"></span>
  </div>
  <div class="bake" id="bakePreviewBanner" role="status"><span id="bakeBannerText"></span><div class="row">
    {btn("btnPlayBakePreview","Play","play")}{btn("btnFillerBuildEffects","Build effects layer","layers")}
    {btn("btnToggleEffectEye",'<span id="effectEyeLabel">Hide effects</span>',"eye",attrs='aria-pressed="true" hidden')}
    {btn("btnMixDownEffects","Mix down","merge","btn-primary",attrs="hidden")}{btn("btnApplyBake","Apply","check","btn-primary")}{btn("btnDiscardBake","Discard","x","btn-danger")}
  </div></div>
  <div class="tl-area"><canvas id="overviewCanvas" aria-label="Timeline overview"></canvas><div class="tl-wrap" id="timelineWrap"><canvas id="timelineCanvas" aria-label="Lip-sync timeline"></canvas></div></div>
</section>
</div>
<input type="file" id="audioFileInput" accept="audio/*,video/*" class="sr-only" tabindex="-1">
<input type="file" id="dubAudioFileInput" accept="audio/*" class="sr-only" tabindex="-1">
<input type="file" id="takeFileInput" accept="audio/*,video/*" class="sr-only" tabindex="-1">
<input type="file" id="subtitleFileInput" accept=".srt,.vtt,.ass,.ssa,.lrc,.sbv,.sub,.ttml,.xml,.txt,.json" class="sr-only" tabindex="-1">
<input type="file" id="pgoFileInput" accept=".pgo,.txt,.json" class="sr-only" tabindex="-1">
<input type="file" id="folderFileInput" webkitdirectory multiple class="sr-only" tabindex="-1">
<div class="popover" id="visemePopover" role="dialog" aria-label="Change mouth shape">
  <div class="row between"><b id="popoverTitle"></b>{btn("popoverClose","","x","btn-ghost",title="Close")}</div>
  <div class="viseme-grid" id="popoverGrid"></div>
  <div class="row">{btn("popoverSplit","Split","split")}{btn("popoverDelete","Merge","merge","btn-danger")}</div>
</div>
{modal("reprocessModal","Re-align with new audio",'<p class="note">Choose an audio file. The timeline is rebuilt to match it.</p><label class="check"><input type="checkbox" id="chkKeepScriptReprocess" checked><span>Keep the current script<small>Lines are placed on the detected speech. If unticked, mouths follow the loudness of the audio with no words.</small></span></label>' + btn("btnChooseReprocessAudio","Choose audio file","file-audio","btn-primary"))}
{modal("scriptWizardModal","Line builder",'<div class="grid2">'+sel("wizCharSelect","Character",[])+sel("wizUnitSelect","Timer",[("s","Seconds"),("f","Frames")])+'<div class="field"><label for="wizStartInput">Start</label><input id="wizStartInput" class="input mono" type="number" step="0.1" min="0"></div><div class="field"><label for="wizEndInput">End</label><input id="wizEndInput" class="input mono" type="number" step="0.1" min="0"></div></div><div class="row" id="wizEffectChips"></div><div class="field"><label for="wizLineInput">Dialogue</label><textarea id="wizLineInput" class="textarea"></textarea></div><div class="card mono" id="wizPreviewLine"></div><div class="row between">'+btn("btnWizUsePlayhead","Use playhead","map-pin")+btn("btnWizAppend","Add to script","plus","btn-primary")+'</div>')}
{modal("wordWizardModal","Pronunciation editor",'<div class="row" id="wordWizardList"></div><div class="field"><label for="wizWordInput">Word</label><input id="wizWordInput" class="input mono" placeholder="e.g. papagayo"></div><div class="field"><label for="wizSayAs">Sounds like (changes the built-in voice)</label><div class="row" style="flex-wrap:nowrap"><input id="wizSayAs" class="input" placeholder="e.g. puppa guy oh">'+btn("btnWizHear","Hear","volume-2")+'</div></div><span class="label">Mouth shapes (tap one below to add, tap a chip to remove)</span><div class="seq" id="wizWordSeqBar"></div><div class="viseme-grid" id="wizWordVisemeGrid"></div><div class="row between"><div class="row">'+btn("btnWizGuessG2p","Guess","wand-sparkles")+btn("btnWizClearSeq","Clear","x")+'</div><div class="row">'+btn("btnWizClearSaved","Forget all saved","trash-2","btn-danger")+btn("btnWizSaveWord","Save word","check","btn-primary")+'</div></div>')}
{modal("subtitleImportModal","Import subtitles",'<div class="row">'+btn("btnPickSubtitleFile","Choose file","upload")+'<span class="note mono" id="subModalDetectLabel"></span></div><textarea id="subtitlePasteInput" class="textarea code" placeholder="Or paste SRT, VTT, ASS, LRC, SBV, SUB, TTML, TXT or JSON here"></textarea><span class="label">Script preview</span><div class="card mono reading" id="subModalPreview"></div>'+btn("btnApplySubtitleImport","Import","check","btn-primary"))}
{modal("helpModal","Keyboard and mouse",'<table class="keys">'+"".join(f"<tr><td>{a}</td><td>{b}</td></tr>" for a,b in keys)+'</table>')}
<div class="toasts" id="toastStack" role="status" aria-live="polite"></div>
<aside class="ad-panel" id="adPanel" aria-label="Sponsored panel" aria-hidden="true"><div class="ad-panel-head"><span>Sponsored</span></div><iframe class="ad-frame" id="adFrame" title="Advertisement" sandbox="allow-scripts allow-same-origin" loading="lazy" tabindex="-1"></iframe></aside>'''
