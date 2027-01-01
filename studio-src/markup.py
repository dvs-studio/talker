"""Markup for audio-studio.html. build(ic) receives the icon helper."""

def build(ic):
    def btn(i, label, icon, cls="", attrs=""):
        return f'<button type="button" class="btn {cls}" id="{i}" {attrs}>{ic(icon)}<span>{label}</span></button>' if i else f'<button type="button" class="btn {cls}" {attrs}>{ic(icon)}<span>{label}</span></button>'
    def ib(i, icon, title, cls="btn-ghost"):
        return f'<button type="button" class="btn btn-icon {cls}" id="{i}" title="{title}" aria-label="{title}">{ic(icon)}</button>'
    def act(a, label, icon, cls=""):
        return f'<button type="button" class="btn {cls}" data-act="{a}">{ic(icon)}<span>{label}</span></button>'
    def tool(a, label, icon):
        return f'<button type="button" class="tool" data-act="{a}">{ic(icon)}<span>{label}</span></button>'
    def tab(t, label, icon):
        return f'<button type="button" class="tool tab" data-tab="{t}" aria-selected="false">{ic(icon)}<span>{label}</span></button>'
    def fx(name, label):
        return f'<button type="button" class="btn" data-fx="{name}">{label}</button>'
    def rng(i, label, lo, hi, step, val, unit=""):
        return f'<div class="field"><label for="{i}">{label}<output>{val}{unit}</output></label><input type="range" id="{i}" min="{lo}" max="{hi}" step="{step}" value="{val}" oninput="this.previousElementSibling.lastElementChild.value=this.value+\'{unit}\'"></div>'
    def num(i, label, val="0", step="0.05"):
        return f'<div class="field"><label for="{i}">{label}</label><input class="input" type="number" inputmode="decimal" id="{i}" step="{step}" value="{val}"></div>'
    def card(title, body):
        return f'<section class="block"><h3>{title}</h3>{body}</section>'
    def sel(i, opts, label):
        o = "".join(f'<option value="{v}">{t}</option>' for v, t in opts)
        return f'<div class="field"><label for="{i}">{label}</label><select class="select" id="{i}">{o}</select></div>'

    clip = (
        '<p class="note" id="selInfo"></p>'
        + card("Fade selection", f'<p class="note">Fades the selected clip, or the start and end of the selected range. Undo reverses it.</p>{num("fadeLen","Fade length (s)","0.5","0.05")}<div class="grid2">{act("fadeInSel","Fade in","trending-up")}{act("fadeOutSel","Fade out","trending-down")}{act("fadeBothSel","In and out","move-horizontal")}</div>')
        + '<div id="clipProps">' + card("Clip", f'<div class="grid2">{num("clipStart","Starts at (s)")}{num("clipLen","Length (s)")}{num("clipGain","Volume (dB)","0","1")}<span></span>{num("fadeIn","Fade in (s)")}{num("fadeOut","Fade out (s)")}</div><div class="grid2">{act("duplicate","Duplicate","copy")}{act("splitPauses","Split at pauses","scissors")}</div>') + '</div>'
        + card("Edit", f'<div class="grid2">{act("join","Join clips","link")}{act("keepRange","Keep range only","crop")}{act("insertSilence","Insert silence","between-vertical-start")}{num("silenceLen","Silence length (s)","1","0.1")}</div>{num("pauseGap","A pause is at least (s)","0.24","0.02")}')
        + card("Track", f'<div class="field"><label for="trackName">Name</label><input class="input" id="trackName"></div><div class="field"><label for="trackGain">Volume<span id="trackGainV"></span></label><input type="range" id="trackGain" min="-30" max="12" step="1"></div><div class="field"><label for="trackPan">Pan<span id="trackPanV"></span></label><input type="range" id="trackPan" min="-1" max="1" step="0.05"></div><div class="grid2">{act("addTrack","Add track","plus")}{act("removeTrack","Remove track","trash-2","btn-danger")}</div>')
        + card("Loop handle", '<p class="note">Drag the loop button onto a clip, line or selected range. By touch, double-tap it first.</p>' + num("loopDelay", "Touch reveal delay (ms)", "200", "50"))
        + card("Saved loops", '<div class="list" id="loopList"></div>' + f'<div class="row lab-presets"><input class="input" id="loopName" placeholder="Loop name" aria-label="Loop name">{btn("btnLoopSave","Save","bookmark")}</div><p class="note">Saves the selected range or clip. Loops are kept in the project file.</p>')
        + card("Recording", '<label class="check"><input type="checkbox" id="recOverdub" checked><span>Play other tracks while recording<small>Use headphones to stop them being picked up.</small></span></label><label class="check"><input type="checkbox" id="recClean"><span>Browser voice clean-up<small>Echo and noise suppression by the browser.</small></span></label>' + num("recLatency", "Move takes earlier by (ms)", "0", "10"))
    )
    clean = (
        '<p class="note">Applies to the selected clip, or to the selected range on the current track.</p>'
        + card("Noise", f'<p class="note" id="noiseState"></p><button type="button" class="btn" data-act="learnNoise">Learn noise from selection</button>{rng("nrAmount","Strength",6,36,1,18," dB")}{fx("denoise","Reduce noise")}<div class="row lab-presets"><input class="input" id="noiseName" placeholder="Profile name" aria-label="Profile name">{btn("btnNoiseSave","Save","bookmark")}</div><div class="row lab-presets"><select class="select" id="noiseSel" aria-label="Saved noise profiles"></select>{btn("btnNoiseUse","Use","check")}{ib("btnNoiseDel","trash-2","Delete profile")}</div>{rng("gateTh","Gate threshold",-70,-20,1,-45," dB")}{fx("gate","Noise gate")}')
        + card("Level", f'<div class="grid2">{fx("normalize","Normalise")}{fx("limit","Limiter")}{fx("louder","Louder 3 dB")}{fx("quieter","Quieter 3 dB")}{fx("silence","Silence")}{fx("dc","Fix DC offset")}</div>')
        + card("Filters", f'{rng("hpFreq","Low cut",40,400,10,80," Hz")}{fx("highpass","Cut rumble")}{rng("lpFreq","High cut",3000,16000,500,10000," Hz")}{fx("lowpass","Cut hiss")}{sel("humFreq",[("50","50 Hz mains"),("60","60 Hz mains")],"Mains hum")}{fx("dehum","Remove hum")}')
        + card("Equaliser", f'{rng("eqLow","Low",-12,12,1,0," dB")}{rng("eqMid","Middle",-12,12,1,0," dB")}{rng("eqHigh","High",-12,12,1,0," dB")}{fx("eq","Apply EQ")}')
        + card("Compressor", f'{rng("cpTh","Threshold",-40,0,1,-18," dB")}{rng("cpRatio","Ratio",1.5,12,0.5,3,":1")}{rng("cpMakeup","Make-up gain",0,18,1,4," dB")}{fx("compress","Compress")}')
    )
    voice = (
        '<p class="note">Applies to the selected clip or range. Undo reverses it.</p>'
        + card("Test window", '<p class="note">Turn the dials and listen before changing anything.</p>' + btn("labOpen","Open the voice test window","sliders-vertical","btn-primary btn-block"))
        + card("Text to speech", '<div class="field"><label for="ttsText">Text</label><textarea class="textarea" id="ttsText" rows="3" placeholder="Hello there!"></textarea></div>' + sel("ttsVoice",[("adam","Adam")],"Voice") + rng("ttsRate","Speaking rate",0.6,1.6,0.05,1,"x") + rng("ttsPitch","Voice pitch",-8,8,1,0," st") + '<label class="check"><input type="checkbox" id="ttsCue" checked><span>Add a matching subtitle line</span></label>' + f'<div class="grid2">{btn("ttsPlay","Listen","play")}{btn("ttsAdd","Add at playhead","message-square-text")}</div>')
        + card("Presets", f'<div class="grid2">{fx("deep","Deep")}{fx("chipmunk","Chipmunk")}{fx("robot","Robot")}{fx("radio","Radio")}{fx("echo","Echo")}{fx("reverb","Room reverb")}{fx("tremolo","Tremolo")}{fx("reverse","Reverse")}</div>')
        + card("Pitch and speed", f'{rng("pitchSt","Pitch",-12,12,1,0," st")}{fx("pitch","Change pitch")}{rng("speedX","Speed",0.5,2,0.05,1,"x")}{fx("speed","Change speed")}<p class="note">Speed changes the clip length and keeps the pitch.</p>')
    )
    subs = (
        f'<div class="grid2">{act("addCue","Add line","plus")}{act("autoCues","Time from audio","audio-lines")}</div>'
        + '<div class="list" id="cueList"></div>'
        + card("Speech to text (PC)", '<div id="speechPanel"></div>')
        + card("Files", f'<div class="grid2">{btn("btnSubImport","Import","upload")}{btn("btnSubExport","Export","download")}</div>' + sel("subFormat",[(x, x.upper()) for x in ["srt","vtt","ass","lrc","sbv","sub","ttml","txt","json"]],"Export format"))
    )
    file = (
        card("Lip Sync Studio", f'{btn("btnSend","Send to Lip Sync Studio","send","btn-primary btn-block")}<p class="note">Saves one file with the mixed audio and subtitle lines. To bring work the other way, import the file made there.</p><a class="btn btn-block" href="index.html" target="_blank" rel="noopener">{ic("external-link")}Open Lip Sync Studio</a>')
        + card("Export audio", sel("expFormat",[("wav16","WAV 16-bit"),("wav24","WAV 24-bit"),("wav32","WAV 32-bit float"),("mp3","MP3"),("flac","FLAC (lossless)"),("aiff","AIFF"),("m4a","M4A / AAC (converter)"),("ogg","OGG Vorbis (converter)"),("opus","Opus (converter)"),("ac3","AC3 (converter)"),("wma","WMA (converter)")],"Format")
               + f'<div class="grid2">{sel("expScope",[("all","Whole mix"),("range","Selected range"),("track","Current track only")],"What")}{sel("expChannels",[("2","Stereo"),("1","Mono")],"Channels")}{sel("expRate",[("0","Project rate"),("48000","48 kHz"),("44100","44.1 kHz"),("22050","22.05 kHz"),("16000","16 kHz")],"Sample rate")}<div id="kbpsField" hidden>{sel("expKbps",[("192","192 kbps"),("320","320 kbps"),("128","128 kbps"),("96","96 kbps")],"MP3 quality")}</div></div>{btn("btnExport","Export","download","btn-primary btn-block")}<p class="note">Formats marked converter download FFmpeg (about 31 MB) the first time, so they need internet.</p>')
        + card("Export tracks", '<p class="note">One file per track, all the same length, so they line up in another editor.</p>' + sel("zipFormat",[("wav16","WAV 16-bit"),("wav24","WAV 24-bit"),("flac","FLAC")],"Format") + btn("btnZip","Export tracks as ZIP","file-archive","btn-block"))
        + card("Project", f'<div class="grid2">{btn("btnSave2","Save project","save")}{btn("btnOpen","Open project","folder-open")}{btn("btnNew","New","file-plus")}</div>')
    )
    tools = (
        card("Merge tracks", '<p class="note">Combines tracks into one clip, keeping their levels and panning.</p>' + f'<div class="grid2">{btn("btnMergeDown","With track below","merge")}{btn("btnMergeAll","All audible","blend")}</div>')
        + card("Auto-ducking", '<p class="note" id="duckTarget"></p>' + sel("duckBy",[("all","All other tracks")],"While these have sound") + rng("duckAmount","Turn down by",3,30,1,12," dB") + rng("duckTh","Trigger level",-60,-15,1,-40," dB") + num("duckRelease","Come back over (s)","0.5","0.05") + btn("btnDuck","Duck this track","volume-2"))
        + card("Centre and sides", '<p class="note">Splits a stereo clip into what sits in the middle (often the voice) and what is spread to the sides. A simple filter, not AI stem separation.</p>' + btn("btnMidSide","Split selected clip","split"))
        + card("Batch processing", '<p class="note">Applies the same clean-up to many files and saves them as a ZIP. The timeline is not touched.</p>'
               + "".join(f'<label class="check"><input type="checkbox" id="{i}"{c}><span>{t}</span></label>' for i, t, c in [("batDc","Fix DC offset",""),("batHp","Cut rumble below 80 Hz",""),("batNr","Reduce noise",""),("batGate","Noise gate",""),("batTrim","Trim silence at both ends"," checked"),("batNorm","Normalise"," checked")])
               + sel("batFormat",[("wav16","WAV 16-bit"),("mp3","MP3 192 kbps"),("flac","FLAC")],"Save as") + btn("btnBatch","Choose files and process","file-archive"))
    )
    lab_dials = "".join(f'<div class="dial" data-dial="{k}" tabindex="0" role="slider" aria-label="{t}" aria-valuemin="{lo}" aria-valuemax="{hi}"><svg viewBox="0 0 64 64" aria-hidden="true"><circle class="dial-track" cx="32" cy="32" r="24" stroke-dasharray="113.1 200" transform="rotate(135 32 32)"/><circle class="dial-arc" cx="32" cy="32" r="24" transform="rotate(135 32 32)"/><line class="dial-pin" x1="32" y1="32" x2="32" y2="14"/></svg><span>{t}</span><output></output></div>'
                        for k, t, lo, hi in [("pitch","Pitch",-12,12),("speed","Speed",0.5,2),("low","Low",-12,12),("mid","Middle",-12,12),("high","High",-12,12),("robot","Robot",0,100),("radio","Radio",0,100),("tremolo","Tremolo",0,100),("echo","Echo",0,100),("echoTime","Echo time",0.05,0.8),("reverb","Reverb",0,100),("room","Room size",0.1,1)])
    lab = (f'<div class="modal" id="lab"><div class="modal-card lab-card"><div class="row between"><h2>Voice test window</h2>{ib("labClose","x","Close")}</div>'
           f'<p class="note" id="labInfo"></p><div class="row lab-presets"><select class="select" id="labPreset" aria-label="Preset"></select>{ib("labDelete","trash-2","Delete preset")}</div>'
           f'<div class="dials">{lab_dials}</div><p class="note">Drag a dial up or right to raise it. Double-tap to reset.</p>'
           f'<div class="row lab-presets"><input class="input" id="labName" placeholder="Name for these settings" aria-label="Preset name">{btn("labSave","Save","bookmark")}</div>'
           f'<div class="grid2">{btn("labOriginal","Original","play")}{btn("labPlay","Preview","play","btn-primary")}{btn("labStop","Stop","square")}{btn("labApply","Apply to selection","check","btn-primary")}</div></div></div>')
    AUTHOR_ICON = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4IiB3aWR0aD0iMTI4IiBoZWlnaHQ9IjEyOCI+CiAgPGNpcmNsZSBjeD0iNjQiIGN5PSI0NiIgcj0iMjQiIGZpbGw9IiNkOGRlZWEiIGZpbGwtb3BhY2l0eT0iMC45MiIvPgogIDxwYXRoIGQ9Ik0yMiAxMDhjMi0yMiAyMC0zNiA0Mi0zNnM0MCAxNCA0MiAzNiIgZmlsbD0iI2Q4ZGVlYSIgZmlsbC1vcGFjaXR5PSIwLjkyIi8+Cjwvc3ZnPg=="
    about = (
        card("Developer", f'<div class="about-card"><div class="author-avatar-wrap"><img class="author-avatar" id="authorAvatar" alt="Victory Ukpong" src="{AUTHOR_ICON}"></div><h3 class="author-name">Victory Ukpong</h3><p class="author-bio" id="authorBio">“A local-first multitrack audio editor for recording, cleaning up dialogue, applying effects, and handing audio to Lip Sync Studio.”</p></div>')
        + card("Licences", '<div class="license-block" aria-describedby="licenseTooltip"><p class="license-notice">This application includes third-party open-source software and assets. Their full licence texts are reproduced below.</p><details class="license-full"><summary>Full licence texts</summary><pre id="licenseFullText" class="license-full-text" aria-label="Full third-party licence text">Loading licence text…</pre></details><div class="license-links" id="licenseLinks">' + "".join(f'<a class="license-link" href="LICENSES.txt" target="_blank" rel="noopener" title="All included third-party software and assets are used under their respective licences. Click an acronym to view the full LICENSES.txt document.">{k}</a>' for k in ("BSD", "ISC", "LGPL", "MIT", "OFL")) + '</div><div class="license-tooltip" id="licenseTooltip" role="tooltip">All included third-party software and assets are used under their respective licences. Click an acronym to view the full LICENSES.txt document.</div></div>')
    )
    panes = "".join(f'<div data-pane="{k}" class="pane" hidden>{v}</div>' for k, v in [("clip", clip), ("clean", clean), ("voice", voice), ("subs", subs), ("file", file), ("tools", tools), ("about", about)])
    return f'''<div class="studio" id="app">
<header class="topbar">
  <span class="brand"><span class="brand-mark">{ic("audio-lines")}</span><span>Audio Studio</span></span>
  <input class="project-name" id="projName" aria-label="Project name">
  <span class="spacer"></span>
  {btn("btnImport","Import","folder-open")}
  {ib("btnUndo","undo-2","Undo")}{ib("btnRedo","redo-2","Redo")}
  <div class="ads-ctrl" id="adsCtrl"><label class="ads-switch" title="Show or hide ads"><input type="checkbox" id="adsToggle"><span>Ads</span></label><input type="url" class="ads-url" id="adsUrlInput" placeholder="Ad URL..." aria-label="Ad URL"></div>
  {ib("btnSave","save","Save project","btn-primary")}
</header>
<div class="transport">
  <button type="button" class="btn btn-icon rec-btn" id="btnRec" title="Record" aria-label="Record">{ic("mic")}</button>
  {ib("btnStop","square","Stop","")}
  <button type="button" class="btn btn-icon btn-primary" id="btnPlay" aria-label="Play or pause">{ic("play")}</button>
  <button type="button" class="btn btn-icon" id="btnLoop" aria-label="Loop" aria-pressed="false">{ic("repeat")}</button>
  <span class="timecode" id="time">0:00.00</span>
  <div class="meter"><i id="meter"></i></div>
  <span class="spacer"></span>
  {ib("btnZoomOut","zoom-out","Zoom out")}<input type="range" id="zoom" min="0" max="1" step="0.005" aria-label="Zoom">{ib("btnZoomIn","zoom-in","Zoom in")}{ib("btnFit","maximize-2","Fit project")}{ib("btnSpectro","activity","Spectrogram view")}
</div>
<main class="work">
  <div class="heads" id="heads"></div>
  <div class="lanes"><canvas id="timeline"></canvas><div class="hint" id="hint">Press the red button to record, or Import a file.<br>Drag along the ruler to select a range.</div></div>
</main>
<aside class="sheet"><div class="pane-head"><h2 id="sheetTitle"></h2>{ib("sheetClose","x","Close panel")}</div><div class="pane-body">{panes}</div></aside>
<nav class="tools">
  <div class="tool-row">{tool("split","Split","scissors-line-dashed")}{tool("cut","Cut","scissors")}{tool("copy","Copy","copy")}{tool("paste","Paste","clipboard-paste")}{tool("delete","Delete","trash-2")}{tool("ripple","Close gap","fold-horizontal")}</div>
  <span class="tool-sep"></span>
  <div class="tool-row">{tab("clip","Clip","sliders-horizontal")}{tab("clean","Clean","sparkles")}{tab("voice","Voice","mic-vocal")}{tab("subs","Subtitles","captions")}{tab("tools","Tools","wrench")}{tab("file","Export","file-output")}{tab("about","About","info")}</div>
</nav>
</div>
<div class="popover menu" id="menu">{act("split","Split at playhead","scissors-line-dashed")}{act("cut","Cut","scissors")}{act("copy","Copy","copy")}{act("paste","Paste here","clipboard-paste")}{act("duplicate","Duplicate","copy-plus")}{act("delete","Delete","trash-2")}{act("ripple","Delete and close gap","fold-horizontal")}{act("addCue","Add subtitle line","captions")}</div>
{lab}
<div class="modal" id="ask"><div class="modal-card"><p id="askText"></p><div class="row between"><button type="button" class="btn" id="askNo">Cancel</button><button type="button" class="btn btn-primary" id="askYes">OK</button></div></div></div>
<div class="modal" id="busy"><div class="modal-card"><p id="busyText"></p></div></div>
<button type="button" class="loop-handle" id="loopPop" hidden aria-label="Drag to loop">{ic("repeat")}</button><div class="loop-handle ghost" id="loopGhost" hidden>{ic("repeat")}</div>
<div class="toasts" id="toasts" aria-live="polite"></div>
<aside class="ad-panel" id="adPanel" aria-label="Sponsored panel" aria-hidden="true"><div class="ad-panel-head"><span>Sponsored</span></div><iframe class="ad-frame" id="adFrame" title="Advertisement" sandbox="allow-scripts allow-same-origin" loading="lazy" tabindex="-1"></iframe></aside>
<input type="file" id="filePick" hidden>'''
