  // @BM-09: UI CONTROLLER, ACCESSIBILITY, KEYBOARD & UNDO/REDO
  const ICONS = JSON.parse($("iconData").textContent);
  const icon = (name) => ICONS[name] || "";
  const el = (tag, attrs = {}, html = "") => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    node.innerHTML = html;
    return node;
  };
  const chip = (cls, iconName, label, title) => el("button", { type: "button", class: `btn ${cls} ${label ? "" : "btn-icon"}`, title: title || label, "aria-label": title || label }, icon(iconName) + (label || ""));
  const options = (list, current) => list.map(([v, t]) => `<option value="${escapeHtml(v)}"${v === current ? " selected" : ""}>${escapeHtml(t)}</option>`).join("");
  const openModal = (id) => $(id).classList.add("open");
  const closeModals = () => document.querySelectorAll(".modal.open").forEach((m) => m.classList.remove("open"));

  function updateUndoButtons() {
    $("btnUndo").disabled = !STATE.history.length;
    $("btnRedo").disabled = !STATE.future.length;
  }
  function updateTimecode() { $("timecodeDisplay").textContent = formatTime(STATE.playhead); }
  let _shownPlaying = null;
  function updateTransportButtons() {
    if (_shownPlaying === STATE.playing) return;
    _shownPlaying = STATE.playing;
    $("btnPlayPause").innerHTML = icon(STATE.playing ? "pause" : "play");
  }
  function onPlaybackStarted(offset) {
    _liveCursor = offset - 0.02;
    synth?.speaking && STATE.liveVoice && synth.cancel();
    playEffectPreviewFrom(offset);
  }
  function onPlaybackStopped() {
    stopEffectPreviewPlayback();
    if (STATE.liveVoice && !STATE.osIsolatedBusy) synth?.cancel();
  }

  function seek(t) {
    STATE.playhead = clamp(t, 0, STATE.duration);
    STATE.playingSelectionOnly = false;
    if (STATE.playing) AUDIO_ENGINE.play(STATE.playhead);
    updateTimecode();
    ensurePlayheadVisible();
  }
  function ensurePlayheadVisible() {
    const x = timeToX(STATE.playhead), w = tlWrap.clientWidth;
    if (x > w - 40 || x < TL_LEFT_GUTTER) STATE.timelineScrollX = clamp(STATE.playhead * STATE.timelineZoom - 60, 0, maxScrollX());
  }
  function togglePlay() {
    if (STATE.playing) { AUDIO_ENGINE.pause(); return; }
    STATE.playingSelectionOnly = false;
    if (STATE.playhead >= STATE.duration - 0.02) STATE.playhead = 0;
    AUDIO_ENGINE.play(STATE.playhead);
  }

  // ---- Lists ----
  function renderCharacterList() {
    const list = $("charList");
    list.textContent = "";
    for (const c of STATE.characters) {
      const lines = STATE.sentences.filter((s) => s.charId === c.id).length;
      const row = el("button", { type: "button", class: `char-row${c.id === STATE.activeCharacterId ? " active" : ""}` },
        `<span class="char-swatch" style="background:${c.skin};border-color:${c.shirt}"></span><span><b>${escapeHtml(c.name)}</b><small>${lines} line${lines === 1 ? "" : "s"}</small></span>`);
      row.addEventListener("click", () => { STATE.activeCharacterId = c.id; STATE.selectedSegment = null; syncAllUI(); });
      list.appendChild(row);
    }
  }

  function updateCharacterInspector() {
    const c = getActiveCharacter();
    if (!c) return;
    const set = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; };
    set("charNameInput", c.name); set("charLook", c.assetKey); set("charSkinColor", c.skin); set("charHairColor", c.hair); set("charShirtColor", c.shirt);
    set("charMouthScale", c.mouthScale); set("charMouthX", c.mouthX); set("charMouthY", c.mouthY); set("charBlinkSec", c.blinkInterval);
    $("valMouthScale").textContent = Number(c.mouthScale).toFixed(2);
    $("valMouthX").textContent = c.mouthX; $("valMouthY").textContent = c.mouthY;
    $("valBlinkSec").textContent = Number(c.blinkInterval).toFixed(1);
    const n = c.customAssets ? Object.keys(c.customAssets.mouths).length : 0;
    $("charAssetStatus").textContent = n ? `${n} custom mouth images loaded for ${c.name}.` : `${c.name} uses the built-in artwork.`;
    document.querySelectorAll("#charList .char-row").forEach((row, i) => row.classList.toggle("active", STATE.characters[i]?.id === c.id));
  }

  function renderScriptList() {
    const list = $("scriptList");
    if (list.contains(document.activeElement)) return;
    list.textContent = "";
    const chars = STATE.characters.map((c) => [c.id, c.name]);
    for (const s of STATE.sentences) {
      const color = STATE.characters.find((c) => c.id === s.charId)?.shirt || "#888";
      const card = el("div", { class: "card", style: `border-left:3px solid ${color}` },
        `<div class="row" style="flex-wrap:nowrap"><select class="select" aria-label="Character">${options(chars, s.charId)}</select>
          <input class="input mono" type="number" step="0.05" min="0" value="${s.start.toFixed(2)}" aria-label="Start seconds" style="width:74px">
          <input class="input mono" type="number" step="0.05" min="0" value="${s.end.toFixed(2)}" aria-label="End seconds" style="width:74px"></div>
         <textarea class="textarea" rows="2" style="min-height:48px" aria-label="Line text">${escapeHtml(s.text)}</textarea><div class="row between"><span></span></div>`);
      const [sel] = card.getElementsByTagName("select");
      const [start, end] = card.querySelectorAll("input");
      const text = card.querySelector("textarea");
      const edit = (fn) => {
        if (blockedByLock()) { syncAllUI(); return; }
        pushHistory(); fn(); alignSentencesToTimeline(); document.activeElement?.blur(); syncAllUI();
      };
      sel.addEventListener("change", () => edit(() => { s.charId = sel.value; delete s.timing; }));
      start.addEventListener("change", () => edit(() => {
        const len = s.end - s.start;
        s.start = Math.max(0, Number(start.value) || 0);
        if (s.end <= s.start + 0.1) s.end = s.start + len;
        extendDuration(s.end);
      }));
      end.addEventListener("change", () => edit(() => { s.end = Math.max(s.start + 0.15, Number(end.value) || 0); extendDuration(s.end); }));
      text.addEventListener("change", () => edit(() => { s.text = text.value.replace(/\s+/g, " ").trim(); delete s.timing; }));
      const tools = card.lastElementChild;
      const play = chip("btn-ghost", "play", "Play");
      play.addEventListener("click", () => playSelectionRangeImmediate({ kind: "cue", charId: s.charId, id: s.id, start: s.start, end: s.end, label: "Line" }));
      const del = chip("btn-ghost", "trash-2", "", "Delete line");
      del.addEventListener("click", () => edit(() => { STATE.sentences = STATE.sentences.filter((x) => x !== s); TAKES.delete(s.id); }));
      tools.append(play, del);
      list.appendChild(card);
    }
  }

  const sliderRow = (label, min, max, step, value, fmt) => {
    const f = el("div", { class: "field" }, `<span class="label">${label}<span class="mono">${fmt(value)}</span></span><input type="range" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${label}">`);
    const input = f.querySelector("input");
    input.addEventListener("input", () => { f.querySelector(".mono").textContent = fmt(Number(input.value)); });
    return [f, input];
  };
  const charTitle = (c) => `<div class="card-title"><span class="dot" style="background:${c.shirt}"></span>${escapeHtml(c.name)}</div>`;

  function renderBuiltinVoiceList() {
    const list = $("biVoiceList");
    if (list.contains(document.activeElement)) return;
    list.textContent = "";
    for (const c of STATE.characters) {
      const card = el("div", { class: "card" }, charTitle(c));
      const sel = el("select", { class: "select", "aria-label": `Voice for ${c.name}` }, options(Object.entries(TTS_VOICES).map(([k, v]) => [k, v.label]), c.voice.preset));
      sel.addEventListener("change", () => { pushHistory(); c.voice.preset = sel.value; });
      const [rate, rateIn] = sliderRow("Speed", 0.6, 1.6, 0.05, c.voice.rate, (v) => `${v.toFixed(2)}×`);
      const [pitch, pitchIn] = sliderRow("Pitch", -8, 8, 1, c.voice.pitch, (v) => `${v > 0 ? "+" : ""}${v} st`);
      const [formant, formantIn] = sliderRow("Head size", 0.8, 1.25, 0.01, c.voice.formant, (v) => `${(2 - v).toFixed(2)}×`);
      rateIn.addEventListener("change", () => { pushHistory(); c.voice.rate = Number(rateIn.value); });
      pitchIn.addEventListener("change", () => { pushHistory(); c.voice.pitch = Number(pitchIn.value); });
      formantIn.addEventListener("change", () => { pushHistory(); c.voice.formant = Number(formantIn.value); });
      const grid = el("div", { class: "grid3" });
      grid.append(rate, pitch, formant);
      const hear = chip("", "volume-2", "Hear");
      hear.addEventListener("click", () => {
        const first = STATE.sentences.find((s) => s.charId === c.id)?.text || `Hello, my name is ${c.name}.`;
        const r = speakLine(first, c);
        playSamples(r.samples, r.sampleRate);
      });
      card.append(sel, grid, hear);
      list.appendChild(card);
    }
  }

  function renderOsVoiceList() {
    const list = $("osVoiceList");
    if (list.contains(document.activeElement)) return;
    list.textContent = "";
    const n = STATE.osVoices.length;
    $("osVoiceCountNote").textContent = n ? `${n} voices installed on this device.` : "No device voices found yet. Install a voice in your system settings and press Refresh, or use the built-in voice.";
    for (const c of STATE.characters) {
      const card = el("div", { class: "card" }, charTitle(c));
      const p = osPref(c);
      const sel = el("select", { class: "select", "aria-label": `Device voice for ${c.name}` },
        n ? options(STATE.osVoices.map((v) => [v.voiceURI, `${v.name} (${v.lang})`]), p.uri) : "<option>Default voice</option>");
      sel.addEventListener("change", () => { p.uri = sel.value; saveOsVoicePrefs(); });
      const [rate, rateIn] = sliderRow("Speed", 0.5, 2, 0.05, p.rate, (v) => `${v.toFixed(2)}×`);
      const [pitch, pitchIn] = sliderRow("Pitch", 0, 2, 0.05, p.pitch, (v) => v.toFixed(2));
      rateIn.addEventListener("change", () => { p.rate = Number(rateIn.value); saveOsVoicePrefs(); });
      pitchIn.addEventListener("change", () => { p.pitch = Number(pitchIn.value); saveOsVoicePrefs(); });
      const grid = el("div", { class: "grid2" });
      grid.append(rate, pitch);
      const test = chip("", "volume-2", "Test");
      test.addEventListener("click", () => {
        const line = STATE.sentences.find((s) => s.charId === c.id) || { charId: c.id, text: `Hello, my name is ${c.name}.` };
        speakWithOs(line).catch((e) => makeToast(e.message, "error"));
      });
      card.append(sel, grid, test);
      list.appendChild(card);
    }
  }

  function renderTakeList() {
    const list = $("takeList");
    list.textContent = "";
    let ready = 0;
    STATE.sentences.forEach((s, i) => {
      const take = TAKES.get(s.id);
      if (take?.ok) ready++;
      const row = el("div", { class: "take" },
        `<p>${i + 1}. ${escapeHtml(stripTags(s.text) || "(effect only)")}</p><div class="row" style="grid-row:span 2;flex-wrap:nowrap"></div>
         <small class="${take ? (take.ok ? "ok" : "bad") : ""}">${take ? `${take.ok ? `${take.dur.toFixed(2)}s · ` : ""}${escapeHtml(take.note)}` : "Not recorded"}</small>`);
      const box = row.querySelector("div");
      if (take?.ok) {
        const play = chip("btn-ghost", "play", "", "Play take");
        play.addEventListener("click", () => playSamples(take.samples));
        box.appendChild(play);
      }
      const rec = chip("btn-ghost", "mic", "", take ? "Record this line again" : "Record this line");
      rec.addEventListener("click", () => recordTakes([s.id]));
      box.appendChild(rec);
      list.appendChild(row);
    });
    $("takeTag").textContent = `${ready}/${STATE.sentences.length}`;
    $("btnPlaceTakes").disabled = !ready;
  }

  function setTtsEngine(engine) {
    STATE.ttsEngine = engine;
    $("builtinTtsPanel").hidden = engine !== "builtin";
    $("osTtsPanel").hidden = engine !== "os";
    $("btnEngineBuiltin").setAttribute("aria-pressed", String(engine === "builtin"));
    $("btnEngineOs").setAttribute("aria-pressed", String(engine === "os"));
  }

  // ---- Mouth shapes ----
  function mouthThumb(v) {
    const c = document.createElement("canvas");
    c.width = 80; c.height = 60;
    const ctx = c.getContext("2d");
    const img = STATE.sampleAssets.mouths[v.code.toLowerCase()];
    if (img?.naturalWidth) ctx.drawImage(img, 10, 0, 60, 60);
    else drawProceduralMouth(ctx, v.id, 40, 30, 0.6, 1);
    return c;
  }
  function buildVisemeGrid(container, onPick) {
    container.textContent = "";
    for (const v of MASTER_VISEMES) {
      const b = el("button", { type: "button", class: "vchip", style: `--vc:${v.color}`, "data-v": v.id, title: v.phones });
      b.append(mouthThumb(v), document.createTextNode(v.code));
      b.addEventListener("click", () => onPick(v.id));
      container.appendChild(b);
    }
  }
  function markActiveViseme(id) {
    document.querySelectorAll("#visemePalette .vchip, #inspVisemes .vchip, #popoverGrid .vchip").forEach((b) => b.classList.toggle("active", Number(b.dataset.v) === id));
  }
  function buildShapeUi() {
    buildVisemeGrid($("visemePalette"), assignViseme);
    buildVisemeGrid($("inspVisemes"), assignViseme);
    buildVisemeGrid($("popoverGrid"), (id) => { assignViseme(id); hidePopover(); });
    buildVisemeGrid($("wizWordVisemeGrid"), (id) => { _wizWordSeq.push(id); _wizEdited = true; renderWordWizardSeq(); });
    $("shapeGuide").innerHTML = MASTER_VISEMES.map((v) => `<div class="row" style="flex-wrap:nowrap"><span class="dot" style="background:${v.color}"></span><b class="mono" style="width:38px">${v.code}</b><span class="note">${v.phones}</span></div>`).join("");
  }

  const selectedSeg = () => {
    const sel = STATE.selectedSegment;
    const char = sel && STATE.characters.find((c) => c.id === sel.charId);
    const seg = char?.visemes[sel.index];
    return seg ? { char, seg, index: sel.index } : null;
  };
  function assignViseme(id) {
    const hit = selectedSeg();
    if (!hit) { makeToast("Select a block on the timeline first."); return; }
    if (blockedByLock()) return;
    pushHistory();
    hit.seg.visemeId = id;
    updateSegmentInspector();
  }
  function updateSegmentInspector() {
    const hit = selectedSeg();
    const locked = !hit || isEditingLocked();
    for (const id of ["segIntensity", "segStartInput", "segEndInput", "btnSplitSeg", "btnDeleteSeg", "btnMoveSegLeft", "btnMoveSegRight", "btnScaleDown", "btnScaleUp"]) $(id).disabled = locked;
    if (!hit) {
      $("selectedSegSummary").textContent = "Tap a coloured block on the timeline.";
      $("segStartInput").value = $("segEndInput").value = "";
      markActiveViseme(-1);
      return;
    }
    const v = VISEME_BY_ID.get(hit.seg.visemeId);
    $("selectedSegSummary").textContent = `${hit.char.name}: ${v.code}${hit.seg.word ? ` in “${hit.seg.word}”` : ""}, ${(hit.seg.end - hit.seg.start).toFixed(2)}s`;
    if (document.activeElement !== $("segStartInput")) $("segStartInput").value = hit.seg.start.toFixed(2);
    if (document.activeElement !== $("segEndInput")) $("segEndInput").value = hit.seg.end.toFixed(2);
    $("segIntensity").value = hit.seg.intensity;
    $("valSegIntensity").textContent = `${hit.seg.intensity.toFixed(1)}x`;
    markActiveViseme(hit.seg.visemeId);
  }
  function setSegmentBound(which, value) {
    const hit = selectedSeg();
    if (!hit || blockedByLock()) return;
    const { char, seg, index } = hit;
    pushHistory();
    if (which === "start" && index > 0) { const left = char.visemes[index - 1]; seg.start = left.end = clamp(value, left.start + 0.02, seg.end - 0.02); }
    if (which === "end" && index < char.visemes.length - 1) { const right = char.visemes[index + 1]; seg.end = right.start = clamp(value, seg.start + 0.02, right.end - 0.02); }
    normalizeCharacterVisemes(char);
    updateSegmentInspector();
  }
  function splitSelected() {
    const hit = selectedSeg();
    if (!hit || blockedByLock()) return;
    const { char, seg, index } = hit;
    if (seg.end - seg.start < 0.05) { makeToast("That block is too short to split."); return; }
    pushHistory();
    const at = STATE.playhead > seg.start + 0.02 && STATE.playhead < seg.end - 0.02 ? STATE.playhead : (seg.start + seg.end) / 2;
    char.visemes.splice(index + 1, 0, { ...seg, id: uid("v"), start: at });
    seg.end = at;
    updateSegmentInspector();
  }
  function mergeSelected() {
    const hit = selectedSeg();
    if (!hit || hit.char.visemes.length < 2 || blockedByLock()) return;
    const { char, seg, index } = hit;
    pushHistory();
    if (index > 0) char.visemes[index - 1].end = seg.end; else char.visemes[1].start = 0;
    char.visemes.splice(index, 1);
    STATE.selectedSegment = { charId: char.id, index: Math.max(0, index - 1) };
    updateSegmentInspector();
  }

  function showPopover() {
    const hit = selectedSeg();
    if (!hit) return;
    const pop = $("visemePopover");
    pop.classList.add("open");
    $("popoverTitle").textContent = `${hit.char.name}: change shape`;
    const r = $("btnEditShape").getBoundingClientRect();
    pop.style.left = `${clamp(r.left, 8, window.innerWidth - pop.offsetWidth - 8)}px`;
    pop.style.top = `${Math.max(8, r.top - pop.offsetHeight - 8)}px`;
    markActiveViseme(hit.seg.visemeId);
  }
  const hidePopover = () => $("visemePopover").classList.remove("open");

  // ---- Pronunciation editor ----
  let _wizWordSeq = [], _wizEdited = false;
  function renderWordWizardSeq() {
    const bar = $("wizWordSeqBar");
    bar.textContent = "";
    if (!_wizWordSeq.length) bar.innerHTML = '<span class="note">No shapes yet.</span>';
    _wizWordSeq.forEach((vid, i) => {
      const v = VISEME_BY_ID.get(vid);
      const b = el("button", { type: "button", class: "chip", style: `border-color:${v.color}`, title: "Remove" }, `${v.code} ×`);
      b.addEventListener("click", () => { _wizWordSeq.splice(i, 1); _wizEdited = true; renderWordWizardSeq(); });
      bar.appendChild(b);
    });
  }
  function loadWizardWord(word) {
    const key = wordKey(word);
    const custom = customEntry(key);
    $("wizWordInput").value = word;
    $("wizSayAs").value = custom?.say || "";
    _wizEdited = Boolean(custom?.v?.length);
    _wizWordSeq = key ? visemesForWord(key) : [];
    renderWordWizardSeq();
  }
  function openWordWizard() {
    const list = $("wordWizardList");
    list.textContent = "";
    if (!STATE.unrecognizedWords.length) list.innerHTML = '<span class="note">Every word in the script is in the dictionary. You can still override any word.</span>';
    for (const item of STATE.unrecognizedWords) {
      const b = el("button", { type: "button", class: "chip" }, `${escapeHtml(item.word)} (${item.count})`);
      b.addEventListener("click", () => loadWizardWord(item.word));
      list.appendChild(b);
    }
    const picked = STATE.selectionRange?.kind === "word" ? STATE.selectionRange.label : STATE.unrecognizedWords[0]?.word || "";
    loadWizardWord(picked);
    openModal("wordWizardModal");
  }
  function saveWizardWord() {
    const word = wordKey($("wizWordInput").value);
    const say = $("wizSayAs").value.trim();
    if (!word) { makeToast("Type a word first.", "error"); return; }
    const v = _wizEdited ? _wizWordSeq.slice() : [];
    if (!v.length && !say) { delete STATE.customWordLexicon[word]; }
    else STATE.customWordLexicon[word] = { v, say };
    store.set(CUSTOM_WORDS_KEY, STATE.customWordLexicon);
    refreshCustomPronunciations();
    pushHistory();
    STATE.sentences.forEach((s) => { if (stripTags(s.text).toLowerCase().includes(word)) delete s.timing; });
    alignSentencesToTimeline();
    closeModals();
    syncAllUI();
    makeToast(`Saved “${word}”.${say ? " Generate speech again to hear it." : ""}`, "success");
  }

  // ---- Project files and assets ----
  async function loadAudioFile(file, keepScript = true) {
    if (blockedByLock()) return;
    let decoded;
    try { decoded = await AUDIO_ENGINE.decode(file); }
    catch (_) { makeToast(`Could not decode ${file.name}. Try WAV, MP3, OGG or M4A.`, "error"); return; }
    pushHistory();
    setLiveVoice(false);
    AUDIO_ENGINE.use(decoded, file.name, false);
    realignActiveAudio(keepScript);
    makeToast(keepScript && STATE.sentences.length ? `Loaded ${file.name} and fitted the script to it. Undo restores the previous audio.` : `Loaded ${file.name}. Mouths follow its loudness.`, "success");
  }

  async function loadFolderAssets(files, everyone) {
    const found = { mouths: {}, head: null, blink: null };
    const codes = new Set(MASTER_VISEMES.map((v) => v.code.toLowerCase()));
    let count = 0;
    for (const file of files) {
      if (!/\.(png|webp|jpe?g|svg)$/i.test(file.name)) continue;
      const base = file.name.replace(/\.[^.]+$/, "").toLowerCase();
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.src = url;
      try { await img.decode(); } catch (_) { continue; }
      if (codes.has(base)) found.mouths[base] = img;
      else if (base.startsWith("head")) found.head = img;
      else if (base.startsWith("blink")) found.blink = img;
      else continue;
      count++;
    }
    if (!count) { makeToast("No matching images. Name them AI, E, O, U, WQ, FV, L, MBP, etc, rest.", "error"); return; }
    (everyone ? STATE.characters : [getActiveCharacter()]).forEach((c) => { c.customAssets = found; });
    updateCharacterInspector();
    makeToast(`Loaded ${count} images.`, "success");
  }

  function loadDefaultDemoProject() {
    Object.assign(STATE, { projectName: "Morning Broadcast", audioName: "demo_broadcast.wav", fps: 24, duration: 8, playhead: 0, playing: false, aiBlendOnExport: false, manualBlinks: [], history: [], future: [], selectedSegment: null, selectionRange: null });
    const alex = { ...newCharacter("Alex", 0), id: "char_alex" };
    const maya = { ...newCharacter("Maya", 1), id: "char_maya", skin: "#c58d68", hair: "#1f191a", shirt: "#7f3f39", blinkInterval: 3.8 };
    STATE.characters = [alex, maya];
    STATE.activeCharacterId = "char_alex";
    STATE.sentences = [
      { id: "s_alex_1", charId: "char_alex", start: 0.25, end: 3.55, text: "Hello everyone, welcome to the morning studio!", phrases: [] },
      { id: "s_maya_1", charId: "char_maya", start: 4.15, end: 7.30, text: "Sound check one two three, ready to roll!", phrases: [] }
    ];
    AUDIO_ENGINE.buffer = AUDIO_ENGINE.silence(8);
    alignSentencesToTimeline();
    fitTimelineToView();
    syncAllUI();
  }

  // Autosave: script, timing and settings. Audio is never stored.
  let _lastSaved = null;
  function autosave() {
    if (STATE.pendingBake || STATE.osIsolatedBusy || (!STATE.history.length && !_lastSaved)) return;
    const json = snapshotProject();
    if (json !== _lastSaved && store.set(PROJECT_KEY, json)) _lastSaved = json;
  }
  function hasSavedSession() {
    const json = store.get(PROJECT_KEY, null);
    if (typeof json !== "string") return false;
    try { return Boolean(JSON.parse(json)?.characters?.length); } catch (_) { return false; }
  }
  function updateRestoreSessionBtn() {
    const btn = $("btnRestoreSession");
    if (btn) btn.disabled = !hasSavedSession();
  }
  function restoreAutosave() {
    const json = store.get(PROJECT_KEY, null);
    if (typeof json !== "string") return false;
    try {
      const data = JSON.parse(json);
      if (!data.characters?.length) return false;
      data.characters.forEach(ensureCharacterShape);
      restoreEntry({ json: JSON.stringify(data), buffer: AUDIO_ENGINE.silence(data.duration), peaks: new Float32Array(800), session: null });
      STATE.playhead = 0;
      collectUnknownWords();
      _lastSaved = json;
      return true;
    } catch (_) { return false; }
  }
  async function resetToBuiltinDemo() {
    if (STATE.osIsolatedBusy) stopOsSpeechAndIsolation();
    AUDIO_ENGINE.pause();
    setLiveVoice(false);
    STATE.pendingBake = null;
    STATE.effectLayer = null;
    STATE.sessionAudio = null;
    TAKES.clear();
    STATE.history = [];
    STATE.future = [];
    _lastSaved = null;
    store.remove(PROJECT_KEY);
    loadDefaultDemoProject();
    await generateAllSpeech("fit", false);
    fitTimelineToView();
    syncAllUI();
    makeToast("Reset to the built-in Alex and Maya sample.", "success");
  }

  function syncAllUI() {
    updateUndoButtons();
    updateTimecode();
    updateTransportButtons();
    if (document.activeElement !== $("projectName")) $("projectName").value = STATE.projectName;
    $("fpsSelect").value = String(STATE.fps);
    renderCharacterList();
    updateCharacterInspector();
    const chars = STATE.characters.map((c) => [c.id, c.name]);
    const exportSel = $("exportCharSelect");
    exportSel.innerHTML = options(chars, chars.some(([id]) => id === exportSel.value) ? exportSel.value : STATE.activeCharacterId);
    if (document.activeElement !== $("controlScriptInput")) $("controlScriptInput").value = buildControlScriptFromSentences();
    renderScriptList();
    renderAfterScript();
    renderBuiltinVoiceList();
    renderOsVoiceList();
    renderTakeList();
    updateSegmentInspector();
    updateSelectionUI();
    updateManualBlinkUI();
    updateBakeBannerUI();
    $("sessionAudioStatus").textContent = STATE.sessionAudio ? `${STATE.sessionAudio.name} · ${Math.round(STATE.sessionAudio.bytes / 1024)} KB` : "Nothing generated yet";
    $("btnSaveSessionWav").disabled = $("btnClearSessionAudio").disabled = !STATE.sessionAudio;
    updateRestoreSessionBtn();
    $("lexStatus").textContent = `${LEXICON.map.size.toLocaleString()} English words built in, ${Object.keys(STATE.customWordLexicon).length} of your own.`;
    const unknown = STATE.unrecognizedWords.length;
    $("unknownTag").hidden = !unknown;
    $("unknownTag").textContent = `${unknown} new`;
    $("stageMeta").textContent = `${STATE.characters.length} character${STATE.characters.length === 1 ? "" : "s"} · ${STATE.duration.toFixed(2)}s · ${STATE.audioName}`;
  }

  // ---- Layout: panels, groups, timeline dock ----
  const UI = Object.assign({ tab: "script", panel: true, insp: true, dock: true, dockH: 0, groups: {} }, store.get(UI_KEY, {}));
  const saveUi = () => store.set(UI_KEY, UI);
  const TAB_TITLES = { cast: "Cast", script: "Script", voice: "Voice", shapes: "Mouth shapes", export: "Export", studio: "Studio suite", about: "About" };
  const isPhone = () => window.matchMedia("(max-width: 760px)").matches;
  const isCompact = () => window.matchMedia("(max-width: 1099px)").matches;
  let _phonePanel = false, _compactInsp = false;

  function applyLayout() {
    const app = $("app");
    const panel = isPhone() ? _phonePanel : UI.panel;
    const insp = isCompact() ? _compactInsp : UI.insp;
    app.classList.toggle("no-panel", !panel);
    app.classList.toggle("no-insp", !insp);
    $("btnToggleInspector").setAttribute("aria-pressed", String(insp));
    for (const name of Object.keys(TAB_TITLES)) {
      $(`panel-${name}`).hidden = name !== UI.tab;
      $(`tab-${name}`).setAttribute("aria-selected", String(panel && name === UI.tab));
    }
    $("paneTitle").textContent = TAB_TITLES[UI.tab];
    $("dock").classList.toggle("collapsed", !UI.dock);
    $("btnToggleDock").innerHTML = icon(UI.dock ? "chevrons-down" : "chevrons-up");
    if (UI.dockH && !isPhone()) document.documentElement.style.setProperty("--dock-h", `${clamp(UI.dockH, 220, window.innerHeight - 220)}px`);
    else document.documentElement.style.removeProperty("--dock-h");
    requestAnimationFrame(() => resizeCanvases());
  }
  function showTab(name) {
    if (isPhone()) { _phonePanel = !(_phonePanel && UI.tab === name); _compactInsp = false; }
    else UI.panel = !(UI.panel && UI.tab === name);
    UI.tab = name;
    saveUi();
    applyLayout();
  }
  function toggleInspector() {
    if (isCompact()) _compactInsp = !_compactInsp; else UI.insp = !UI.insp;
    saveUi();
    applyLayout();
  }
  function toggleFocus() {
    const app = $("app");
    const onNow = !app.classList.contains("focus");
    app.classList.toggle("focus", onNow);
    $("btnFocus").setAttribute("aria-pressed", String(onNow));
    if (onNow) { app.classList.add("no-panel", "no-insp"); } else applyLayout();
  }

  function wireLayout() {
    for (const name of Object.keys(TAB_TITLES)) on(`tab-${name}`, "click", () => showTab(name));
    document.querySelectorAll("details.group").forEach((d) => {
      const key = d.dataset.group;
      if (key in UI.groups) d.open = UI.groups[key];
      d.addEventListener("toggle", () => { UI.groups[key] = d.open; saveUi(); });
    });
    on("btnCollapseAll", "click", () => {
      const groups = [...document.querySelectorAll(`#panel-${UI.tab} details.group`)].filter((d) => !d.closest("[hidden]"));
      const open = !groups.some((d) => d.open);
      groups.forEach((d) => { d.open = open; });
    });
    on("btnClosePanel", "click", () => { _phonePanel = false; if (!isPhone()) UI.panel = false; saveUi(); applyLayout(); });
    on("btnToggleInspector", "click", toggleInspector);
    on("btnCloseInspector", "click", toggleInspector);
    on("btnFocus", "click", toggleFocus);
    on("btnToggleDock", "click", () => { UI.dock = !UI.dock; saveUi(); applyLayout(); });
    const grip = $("dockResizer");
    grip.addEventListener("pointerdown", (e) => {
      grip.setPointerCapture(e.pointerId);
      const startY = e.clientY, startH = $("dock").offsetHeight;
      const move = (ev) => { UI.dockH = startH + startY - ev.clientY; applyLayout(); };
      const up = () => { grip.removeEventListener("pointermove", move); saveUi(); };
      grip.addEventListener("pointermove", move);
      grip.addEventListener("pointerup", up, { once: true });
      grip.addEventListener("pointercancel", up, { once: true });
    });
    window.addEventListener("resize", () => { applyLayout(); resizeCanvases(); });
    new ResizeObserver(() => resizeCanvases()).observe(tlWrap);
    const sv = document.querySelector(".stage-view");
    if (sv) new ResizeObserver(() => resizeCanvases()).observe(sv);
  }

  // @BM-09: EVENT WIRING
  function bindEditSlider(id, apply) {
    let armed = true;
    on(id, "input", (e) => {
      if (isEditingLocked()) return;
      if (armed) { pushHistory(); armed = false; }
      apply(e.target.value);
    });
    on(id, "change", () => { armed = true; });
  }
  const pickFile = (inputId, fn) => on(inputId, "change", (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    if (files.length) fn(files);
  });
  const click = (id, fn) => on(id, "click", fn);

  function wireEvents() {
    wireLayout();
    on("projectName", "change", (e) => { pushHistory(); STATE.projectName = e.target.value.trim() || "Untitled"; });
    click("btnUndo", () => undoRedo(STATE.history, STATE.future));
    click("btnRedo", () => undoRedo(STATE.future, STATE.history));
    click("btnHelp", () => openModal("helpModal"));
    document.querySelectorAll(".modal").forEach((m) => m.addEventListener("click", (e) => { if (e.target === m || e.target.closest("[data-close]")) closeModals(); }));

    // Files
    for (const id of ["btnOpenPgo", "btnLoadPgoExport"]) click(id, () => $("pgoFileInput").click());
    pickFile("pgoFileInput", async ([file]) => {
      if (blockedByLock()) return;
      try { TAKES.clear(); setLiveVoice(false); parseHybridPgo(await file.text(), file.name); makeToast(`Opened ${file.name}. Project files hold no audio, so load or generate it again.`, "success"); }
      catch (err) { makeToast(`Could not open ${file.name}: ${err.message}`, "error"); }
    });
    const savePgo = () => downloadBlob(new Blob([serializeHybridPgo()], { type: "text/plain;charset=utf-8" }), `${safeFileName(STATE.projectName)}.pgo`);
    click("btnTopSavePgo", savePgo);
    click("btnExportPgo", savePgo);
    click("btnLoadAudio", () => $("audioFileInput").click());
    let keepScript = true;
    pickFile("audioFileInput", ([file]) => { loadAudioFile(file, keepScript); keepScript = true; });
    click("btnReprocessAudio", () => openModal("reprocessModal"));
    click("btnChooseReprocessAudio", () => { keepScript = $("chkKeepScriptReprocess").checked; closeModals(); $("audioFileInput").click(); });
    click("btnDownloadSelfHtml", () => { downloadBlob(new Blob([PRISTINE_HTML], { type: "text/html" }), "lip-sync-studio.html"); });
    click("btnResetDemo", () => { resetToBuiltinDemo(); });
    click("btnRestoreSession", () => {
      if (blockedByLock()) return;
      if (restoreAutosave()) {
        fitTimelineToView();
        syncAllUI();
        makeToast("Restored your last session. Audio is not stored, so generate or load it again.");
      } else {
        updateRestoreSessionBtn();
        makeToast("No saved session found.");
      }
    });

    click("btnBridgeSend", sendToAudioStudio);
    click("btnBridgeOpen", () => $("bridgeFileInput").click());
    pickFile("bridgeFileInput", ([file]) => bringBackFromAudioStudio(file));

    // Cast
    const addChar = (copy) => {
      if (blockedByLock()) return;
      pushHistory();
      const idx = STATE.characters.length;
      const src = getActiveCharacter();
      let name = copy ? `${src.name} copy` : `Character ${idx + 1}`;
      while (STATE.characters.some((c) => c.name === name)) name += " 2";
      const c = copy ? { ...structuredClone({ ...src, customAssets: null }), id: uid("char"), name, customAssets: src.customAssets, visemes: src.visemes.map((v) => ({ ...v, id: uid("v") })) } : newCharacter(name, idx);
      STATE.characters.push(c);
      normalizeCharacterVisemes(c);
      STATE.activeCharacterId = c.id;
      syncAllUI();
    };
    click("btnAddChar", () => addChar(false));
    click("btnAddCharStage", () => addChar(false));
    click("btnDupChar", () => addChar(true));
    click("btnRemoveChar", () => {
      if (blockedByLock()) return;
      if (STATE.characters.length < 2) { makeToast("Keep at least one character."); return; }
      pushHistory();
      const gone = getActiveCharacter();
      STATE.characters = STATE.characters.filter((c) => c !== gone);
      STATE.sentences = STATE.sentences.filter((s) => s.charId !== gone.id);
      STATE.manualBlinks = STATE.manualBlinks.filter((m) => m.charId !== gone.id);
      STATE.activeCharacterId = STATE.characters[0].id;
      STATE.selectedSegment = STATE.selectionRange = null;
      syncAllUI();
      makeToast(`Removed ${gone.name}. Undo brings them back.`);
    });
    on("charNameInput", "change", (e) => {
      const c = getActiveCharacter(), name = e.target.value.replace(/[{}\t\n]/g, "").trim();
      if (!name) { e.target.value = c.name; return; }
      pushHistory(); c.name = name; e.target.blur(); syncAllUI();
    });
    on("charLook", "change", (e) => { pushHistory(); getActiveCharacter().assetKey = e.target.value; e.target.blur(); });
    for (const [id, key] of [["charSkinColor", "skin"], ["charHairColor", "hair"], ["charShirtColor", "shirt"]]) {
      bindEditSlider(id, (v) => { getActiveCharacter()[key] = v; renderCharacterList(); });
    }
    for (const [id, key] of [["charMouthScale", "mouthScale"], ["charMouthX", "mouthX"], ["charMouthY", "mouthY"], ["charBlinkSec", "blinkInterval"]]) {
      bindEditSlider(id, (v) => { getActiveCharacter()[key] = Number(v); updateCharacterInspector(); });
    }
    let everyone = false;
    click("btnLoadCharFolder", () => { everyone = false; $("folderFileInput").click(); });
    click("btnLoadAllFolder", () => { everyone = true; $("folderFileInput").click(); });
    pickFile("folderFileInput", (files) => loadFolderAssets(files, everyone));
    click("btnResetSamplePng", () => { STATE.characters.forEach((c) => { c.customAssets = null; }); updateCharacterInspector(); makeToast("Built-in artwork restored."); });

    // Script
    click("btnParseControlScript", () => { const v = $("controlScriptInput").value; $("controlScriptInput").blur(); applyControlScriptToTimeline(v); });
    click("btnSyncScriptFromLines", () => { resetToBuiltinDemo(); });
    click("btnAddSentence", () => {
      if (blockedByLock()) return;
      pushHistory();
      const start = STATE.playhead;
      extendDuration(start + 2);
      STATE.sentences.push({ id: uid("s"), charId: STATE.activeCharacterId, start, end: start + 2, text: "New line", phrases: [] });
      alignSentencesToTimeline();
      syncAllUI();
    });
    click("btnAlignScript", () => { if (blockedByLock()) return; pushHistory(); STATE.sentences.forEach((s) => delete s.timing); alignSentencesToTimeline(); syncAllUI(); makeToast("Mouth shapes rebuilt from the script.", "success"); });
    click("btnCopyAfterScript", () => {
      navigator.clipboard?.writeText(buildAfterScriptPlainText()).then(() => makeToast("Copied.", "success"), () => makeToast("Copy was blocked by the browser.", "error"));
    });
    click("btnOpenScriptWizard", openScriptWizard);
    for (const id of ["wizCharSelect", "wizUnitSelect", "wizStartInput", "wizEndInput", "wizLineInput"]) on(id, "input", updateScriptWizardPreview);
    click("btnWizUsePlayhead", () => {
      const f = $("wizUnitSelect").value === "f";
      $("wizStartInput").value = f ? Math.round(STATE.playhead * STATE.fps) : STATE.playhead.toFixed(2);
      $("wizEndInput").value = f ? Math.round((STATE.playhead + 2.5) * STATE.fps) : (STATE.playhead + 2.5).toFixed(2);
      updateScriptWizardPreview();
    });
    click("btnWizAppend", () => {
      const line = $("wizPreviewLine").textContent;
      const ta = $("controlScriptInput");
      ta.value = `${ta.value.trim()}\n${line}`.trim();
      closeModals();
      applyControlScriptToTimeline(ta.value);
    });
    click("btnOpenWordWizard", openWordWizard);
    on("wizWordInput", "change", (e) => loadWizardWord(e.target.value));
    click("btnWizGuessG2p", () => {
      const say = $("wizSayAs").value.trim() || $("wizWordInput").value;
      _wizWordSeq = normalizeText(say).flatMap((t) => t.spoken).flatMap(visemesForWord);
      _wizEdited = false;
      renderWordWizardSeq();
    });
    click("btnWizHear", () => {
      const say = $("wizSayAs").value.trim() || $("wizWordInput").value.trim();
      if (!say) return;
      const r = speakLine(say, getActiveCharacter());
      playSamples(r.samples, r.sampleRate);
    });
    click("btnWizClearSeq", () => { _wizWordSeq = []; _wizEdited = true; renderWordWizardSeq(); });
    click("btnWizSaveWord", saveWizardWord);
    click("btnWizClearSaved", () => {
      STATE.customWordLexicon = {};
      store.set(CUSTOM_WORDS_KEY, {});
      refreshCustomPronunciations();
      pushHistory(); STATE.sentences.forEach((s) => delete s.timing); alignSentencesToTimeline(); closeModals(); syncAllUI();
      makeToast("Forgot all your saved words.");
    });

    // Subtitles
    let subName = "";
    click("btnOpenSubtitleImport", () => { openModal("subtitleImportModal"); refreshSubtitleImportPreview($("subtitlePasteInput").value, subName); });
    click("btnPickSubtitleFile", () => $("subtitleFileInput").click());
    pickFile("subtitleFileInput", async ([file]) => { subName = file.name; $("subtitlePasteInput").value = await file.text(); refreshSubtitleImportPreview($("subtitlePasteInput").value, subName); });
    on("subtitlePasteInput", "input", (e) => { subName = ""; refreshSubtitleImportPreview(e.target.value, ""); });
    click("btnApplySubtitleImport", () => {
      if (blockedByLock()) return;
      const { cues } = parseSubtitlesToCues($("subtitlePasteInput").value, subName, STATE.fps);
      if (!cues.length) { makeToast("No cues found in that text.", "error"); return; }
      pushHistory();
      applyCues(cues);
      closeModals();
      makeToast(`Imported ${cues.length} cue${cues.length === 1 ? "" : "s"}.`, "success");
    });
    click("btnExportSubtitles", () => {
      const f = $("subtitleFormatSelect").value;
      downloadBlob(new Blob([serializeCuesToSubtitle(f, STATE.fps)], { type: "text/plain;charset=utf-8" }), `${safeFileName(STATE.projectName)}.${f}`);
    });
    mountSpeech($("speechPanel"), {
      notify: makeToast,
      onResult: applyTranscript,
      getAudio: () => {
        const buf = AUDIO_ENGINE.buffer;
        if (blockedByLock()) return null;
        if (!buf) { makeToast("Load or generate some audio first.", "error"); return null; }
        return resampleLinear(AUDIO_ENGINE.mono(buf), buf.sampleRate / 16000);
      }
    });

    // Voice
    click("btnEngineBuiltin", () => { setLiveVoice(false); setTtsEngine("builtin"); });
    click("btnEngineOs", () => setTtsEngine("os"));
    click("btnBakeTts", () => { setLiveVoice(false); generateAllSpeech(); });
    click("btnTtsUsePlayhead", () => { $("ttsStartInput").value = STATE.timeDisplayUnit === "f" ? Math.round(STATE.playhead * STATE.fps) : STATE.playhead.toFixed(2); });
    click("btnPreviewInsertBake", () => startBakePreview("tts"));
    click("btnPreviewDubBake", () => startBakePreview("dub"));
    click("btnLoadDubAudio", () => $("dubAudioFileInput").click());
    pickFile("dubAudioFileInput", async ([file]) => {
      try {
        STATE.dubAudioBuffer = await AUDIO_ENGINE.decode(file);
        STATE.dubAudioName = file.name;
        $("dubClipStatus").textContent = `${file.name} (${STATE.dubAudioBuffer.duration.toFixed(2)}s)`;
        $("btnClearDubAudio").disabled = false;
      } catch (_) { makeToast("That file could not be decoded as audio.", "error"); }
    });
    click("btnClearDubAudio", () => { STATE.dubAudioBuffer = null; STATE.dubAudioName = ""; $("dubClipStatus").textContent = "No audio clip: the selection is replaced with speech"; $("btnClearDubAudio").disabled = true; });
    click("btnPlayBakePreview", () => { STATE.playingSelectionOnly = false; AUDIO_ENGINE.play(STATE.pendingBake?.startSec || 0); });
    click("btnFillerBuildEffects", buildTemporaryEffectLayer);
    click("btnToggleEffectEye", toggleEffectLayerVisibility);
    click("btnMixDownEffects", applyPendingBake);
    click("btnApplyBake", applyPendingBake);
    click("btnDiscardBake", discardPendingBake);
    click("btnSyncOs", syncToOsVoice);
    on("chkLiveVoice", "change", (e) => setLiveVoice(e.target.checked));
    click("btnSourceSystem", () => setCaptureSource("system"));
    click("btnSourceMic", () => setCaptureSource("mic"));
    click("btnRecordAll", () => recordTakes(null));
    click("btnReadAloud", readAllAloud);
    click("btnImportTake", () => $("takeFileInput").click());
    pickFile("takeFileInput", ([file]) => importTakeRecording(file));
    click("btnPlaceTakes", placeTakes);
    click("btnRefreshOsVoices", () => { document.activeElement.blur(); refreshOsVoices(); });
    click("btnCancelOsCapture", stopOsSpeechAndIsolation);
    if (synth) synth.addEventListener?.("voiceschanged", refreshOsVoices);
    document.addEventListener("visibilitychange", () => { if (document.hidden && STATE.osIsolatedBusy && _captureSource === "mic") stopOsSpeechAndIsolation(); });
    window.addEventListener("pagehide", () => { synth?.cancel(); autosave(); });

    on("ttsPreset", "change", (e) => { STATE.voiceMod = { preset: e.target.value, ...VOICE_PRESETS[e.target.value] }; syncModUI(); });
    for (const [id, key] of [["ttsSpeed", "speed"], ["ttsPitch", "pitchSt"], ["ttsFormant", "formant"], ["ttsModDepth", "modDepth"], ["ttsDrive", "drive"]]) {
      on(id, "input", (e) => { STATE.voiceMod[key] = Number(e.target.value); syncModUI(); });
    }
    click("btnModulateAudio", applyVoiceChanger);
    click("btnSaveSessionWav", () => downloadBlob(encodeWavBlob(AUDIO_ENGINE.buffer), safeFileName(STATE.audioName.replace(/\.\w+$/, "") + ".wav")));
    click("btnClearSessionAudio", () => {
      pushHistory();
      AUDIO_ENGINE.use(AUDIO_ENGINE.silence(STATE.duration), STATE.audioName, false);
      syncAllUI();
      makeToast("Audio released. Timing and mouths are unchanged.");
    });

    // Inspector
    click("btnSplitSeg", splitSelected);
    click("btnDeleteSeg", mergeSelected);
    click("popoverSplit", () => { splitSelected(); hidePopover(); });
    click("popoverDelete", () => { mergeSelected(); hidePopover(); });
    click("popoverClose", hidePopover);
    click("btnEditShape", showPopover);
    bindEditSlider("segIntensity", (v) => { const hit = selectedSeg(); if (hit) { hit.seg.intensity = Number(v); updateSegmentInspector(); } });
    on("segStartInput", "change", (e) => setSegmentBound("start", Number(e.target.value)));
    on("segEndInput", "change", (e) => setSegmentBound("end", Number(e.target.value)));
    click("btnScaleDown", () => scaleSelectedSegmentSpan(0.85));
    click("btnScaleUp", () => scaleSelectedSegmentSpan(1.18));
    click("btnMoveSegLeft", () => swapSelectedSegment(-1));
    click("btnMoveSegRight", () => swapSelectedSegment(1));
    click("btnBlinkNow", () => { const c = getActiveCharacter(); c.blinkUntil = performance.now() / 1000 + 0.18; });
    click("btnMarkBlinkBoth", () => addManualBlink("both"));
    click("btnMarkBlinkL", () => addManualBlink("left"));
    click("btnMarkBlinkR", () => addManualBlink("right"));
    click("btnClearBlinkMarks", () => { if (blockedByLock()) return; pushHistory(); STATE.manualBlinks = []; updateManualBlinkUI(); });
    on("renderModeSelect", "change", (e) => { STATE.renderMode = e.target.value; });
    on("backdropSelect", "change", (e) => { STATE.backdrop = e.target.value; });
    on("chkGuides", "change", (e) => { STATE.showGuides = e.target.checked; });
    on("chkNames", "change", (e) => { STATE.showNames = e.target.checked; });

    // Exports
    click("btnExportMohoDat", () => exportMohoOrRhubarb("moho", "dat"));
    click("btnExportMohoTsv", () => exportMohoOrRhubarb("moho", "tsv"));
    click("btnExportRhubarbDat", () => exportMohoOrRhubarb("rhubarb", "dat"));
    click("btnExportRhubarbTsv", () => exportMohoOrRhubarb("rhubarb", "tsv"));
    on("chkAiBlend", "change", (e) => { STATE.aiBlendOnExport = e.target.checked; });
    on("chkIntensityExport", "change", (e) => { STATE.includeIntensityExport = e.target.checked; });
    on("chkDedupExport", "change", (e) => { STATE.dedupExport = e.target.checked; });
    on("blendWindowFrames", "input", (e) => { STATE.blendWindowFrames = Number(e.target.value); $("valBlendWin").textContent = e.target.value; });
    click("btnExportVideo", () => { if (!blockedByLock()) exportBakedVideo(); });
    on("blinkType1Case", "change", (e) => { STATE.blinkConfig.type1Case = e.target.value; });
    for (const [id, key, out, fixed] of [["blink1Cadence", "type1Cadence", "valBlink1Cad", 1], ["blink1Hold", "type1HoldFrames", "valBlink1Hold", 0], ["blink2Cadence", "type2Cadence", "valBlink2Cad", 1], ["blink2Stagger", "type2StaggerMs", "valBlink2Stag", 0]]) {
      on(id, "input", (e) => { STATE.blinkConfig[key] = Number(e.target.value); $(out).textContent = Number(e.target.value).toFixed(fixed); });
    }
    for (const f of ["Dat", "Tsv", "Json"]) {
      click(`btnExpBlink1${f}`, () => exportBlinkType1(f.toLowerCase()));
      click(`btnExpBlink2${f}`, () => exportBlinkType2(f.toLowerCase()));
    }

    // Transport and timeline
    click("btnPlayPause", togglePlay);
    click("btnStop", () => AUDIO_ENGINE.stop());
    click("btnPrevFrame", () => seek((Math.round(STATE.playhead * STATE.fps) - 1) / STATE.fps));
    click("btnNextFrame", () => seek((Math.round(STATE.playhead * STATE.fps) + 1) / STATE.fps));
    const pressed = (id, v) => $(id).setAttribute("aria-pressed", String(v));
    pressed("btnLoop", STATE.loop);
    click("btnLoop", () => { STATE.loop = !STATE.loop; pressed("btnLoop", STATE.loop); });
    click("btnSnap", () => { STATE.snap = !STATE.snap; pressed("btnSnap", STATE.snap); });
    click("btnLoopSelection", () => { STATE.playSelectionLoop = !STATE.playSelectionLoop; pressed("btnLoopSelection", STATE.playSelectionLoop); });
    click("btnPlaySelection", () => playSelectionRangeImmediate(STATE.selectionRange));
    click("btnToggleTimeUnit", toggleTimeDisplayUnit);
    on("fpsSelect", "change", (e) => { pushHistory(); STATE.fps = Number(e.target.value); e.target.blur(); syncAllUI(); });
    click("toolSelect", () => setTimelineTool("select"));
    click("toolEdit", () => setTimelineTool("edit"));
    click("toolPan", () => setTimelineTool("pan"));
    const syncHZoom = (val) => {
      const mid = xToTime((TL_LEFT_GUTTER + tlWrap.clientWidth) / 2);
      STATE.timelineZoom = clamp(val, 20, 700);
      $("hZoomSlider").value = Math.round(STATE.timelineZoom);
      STATE.timelineScrollX = clamp(mid * STATE.timelineZoom - (tlWrap.clientWidth - TL_LEFT_GUTTER) / 2, 0, maxScrollX());
    };
    const syncVZoom = (val) => { STATE.timelineVZoom = clamp(val, 0.65, 2.2); $("vZoomSlider").value = STATE.timelineVZoom; };
    on("hZoomSlider", "input", (e) => syncHZoom(Number(e.target.value)));
    on("vZoomSlider", "input", (e) => syncVZoom(Number(e.target.value)));
    click("btnZoomOut", () => syncHZoom(STATE.timelineZoom * 0.8));
    click("btnZoomIn", () => syncHZoom(STATE.timelineZoom * 1.25));
    click("btnZoomFit", fitTimelineToView);
    wireTimelineGestures(syncHZoom, syncVZoom);

    const jump = (e) => {
      const r = ovCanvas.getBoundingClientRect();
      const t = clamp((e.clientX - r.left) / r.width, 0, 1) * STATE.duration;
      STATE.timelineScrollX = clamp(t * STATE.timelineZoom - (tlWrap.clientWidth - TL_LEFT_GUTTER) / 2, 0, maxScrollX());
      STATE.playhead = t;
      if (STATE.playing) AUDIO_ENGINE.play(t);
      updateTimecode();
    };
    on("overviewCanvas", "pointerdown", (e) => { ovCanvas.setPointerCapture(e.pointerId); jump(e); });
    on("overviewCanvas", "pointermove", (e) => { if (e.buttons) jump(e); });

    window.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") { closeModals(); hidePopover(); if (_phonePanel) { _phonePanel = false; applyLayout(); } return; }
      const t = ev.target;
      if (/^(input|textarea|select)$/i.test(t.tagName) || document.querySelector(".modal.open")) return;
      const key = ev.key.toLowerCase();
      if (ev.ctrlKey || ev.metaKey) {
        if (key === "z") { ev.preventDefault(); ev.shiftKey ? undoRedo(STATE.future, STATE.history) : undoRedo(STATE.history, STATE.future); }
        else if (key === "y") { ev.preventDefault(); undoRedo(STATE.future, STATE.history); }
        return;
      }
      if (ev.code === "Space" && t.closest("button, summary")) return; // the focused control handles it
      if (ev.code === "Space" || key === "k") { ev.preventDefault(); togglePlay(); }
      else if (key === "arrowleft" || key === "j") { ev.preventDefault(); $("btnPrevFrame").click(); }
      else if (key === "arrowright" || key === "l") { ev.preventDefault(); $("btnNextFrame").click(); }
      else if (key === "home") { ev.preventDefault(); AUDIO_ENGINE.stop(); }
      else if (key === "+" || key === "=") syncHZoom(STATE.timelineZoom * 1.25);
      else if (key === "-") syncHZoom(STATE.timelineZoom * 0.8);
      else if (key === "s") splitSelected();
      else if (key === "1") setTimelineTool("select");
      else if (key === "2") setTimelineTool("edit");
      else if (key === "3") setTimelineTool("pan");
      else if (key === "f") toggleFocus();
    });
  }

  function syncModUI() {
    const m = STATE.voiceMod;
    for (const [id, out, value, text] of [["ttsSpeed", "valTtsSpeed", m.speed, `${m.speed.toFixed(2)}×`], ["ttsPitch", "valTtsPitch", m.pitchSt, `${m.pitchSt > 0 ? "+" : ""}${m.pitchSt} st`], ["ttsFormant", "valTtsFormant", m.formant, `${m.formant.toFixed(2)}×`], ["ttsModDepth", "valTtsModDepth", m.modDepth, `${m.modDepth}%`], ["ttsDrive", "valTtsDrive", m.drive, `${m.drive}%`]]) {
      $(id).value = value;
      $(out).textContent = text;
    }
  }

  function mainLoop(ts) {
    if (STATE.playing) {
      let t = AUDIO_ENGINE.getCurrentTime();
      const range = STATE.playingSelectionOnly && STATE.selectionRange;
      if (range && t >= range.end) {
        if (STATE.playSelectionLoop) { AUDIO_ENGINE.play(range.start); t = range.start; }
        else { AUDIO_ENGINE.pause(); STATE.playingSelectionOnly = false; t = range.end; }
      } else if (t >= STATE.duration) {
        if (STATE.loop) { AUDIO_ENGINE.play(0); t = 0; STATE.timelineScrollX = 0; }
        else { AUDIO_ENGINE.pause(); t = STATE.duration; }
      }
      STATE.playhead = t;
      if (STATE.playing) driveLiveVoice(t);
      updateTimecode();
      ensurePlayheadVisible();
    }
    renderStageToContext(stageCtx, stageCanvas.width, stageCanvas.height, STATE.playhead, ts / 1000);
    renderTimeline();
    renderOverview();
    requestAnimationFrame(mainLoop);
  }

  // ---- Boot ----
  async function loadDictionary() {
    const bytes = Uint8Array.from(atob($("cmuData").textContent.trim()), (c) => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    LEXICON.load(await new Response(stream).text());
  }
  async function loadArtwork() {
    const data = JSON.parse($("assetData").textContent);
    const jobs = [];
    for (const [group, items] of Object.entries(data)) for (const [key, url] of Object.entries(items)) {
      const img = new Image();
      img.src = url;
      STATE.sampleAssets[group][key] = img;
      jobs.push(img.decode().catch(() => {}));
    }
    await Promise.all(jobs);
  }

  /* About tab, Author card, Licences (acronym links) & online-only Ads */
  function initAboutAndAds() {
    const AUTHOR_FALLBACK_ICON = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4IiB3aWR0aD0iMTI4IiBoZWlnaHQ9IjEyOCI+CiAgPGNpcmNsZSBjeD0iNjQiIGN5PSI0NiIgcj0iMjQiIGZpbGw9IiNkOGRlZWEiIGZpbGwtb3BhY2l0eT0iMC45MiIvPgogIDxwYXRoIGQ9Ik0yMiAxMDhjMi0yMiAyMC0zNiA0Mi0zNnM0MCAxNCA0MiAzNiIgZmlsbD0iI2Q4ZGVlYSIgZmlsbC1vcGFjaXR5PSIwLjkyIi8+Cjwvc3ZnPg==";
    const AUTHOR_FALLBACK_BIO = "A local-first lip sync studio for scripting, voice timing, viseme editing, and animation-ready mouth exports.";
    const APP_LICENSE_CANDIDATES = ["BSD", "ISC", "MIT", "OFL"];
    const LICENSE_NOTICE = "All included third-party software and assets are used under their respective licences. Click an acronym to view the full LICENSES.txt document.";
    const LICENSE_PATTERNS = {
      BSD: /Carnegie Mellon University|\bBSD\b/i,
      ISC: /\bISC License\b/i,
      LGPL: /\bLGPL\b|LAME/i,
      MIT: /\bMIT License\b/i,
      OFL: /\bSIL OPEN FONT LICENSE\b|\bOFL\b/i,
    };
    const AD_SHOW_MS = 8000;
    const isLocalFile = location.protocol === "file:";
    const avatarEl = document.getElementById("authorAvatar");
    const bioEl = document.getElementById("authorBio");
    const licLinksEl = document.getElementById("licenseLinks");
    const licTipEl = document.getElementById("licenseTooltip");
    const licenseFullTextEl = document.getElementById("licenseFullText");
    if (avatarEl && !avatarEl.getAttribute("src")) avatarEl.src = AUTHOR_FALLBACK_ICON;
    if (bioEl) bioEl.textContent = "\u201C" + AUTHOR_FALLBACK_BIO + "\u201D";
    if (licTipEl) licTipEl.textContent = LICENSE_NOTICE;

    const renderLicenseLinks = (keys) => {
      if (!licLinksEl) return;
      licLinksEl.textContent = "";
      for (const key of keys) {
        const a = document.createElement("a");
        a.className = "license-link";
        a.href = "LICENSES.txt";
        a.target = "_blank";
        a.rel = "noopener";
        a.title = LICENSE_NOTICE;
        a.textContent = key;
        licLinksEl.appendChild(a);
      }
    };
    renderLicenseLinks(APP_LICENSE_CANDIDATES);

    // Poll Author.png / author.png every few seconds (on http/https only so file:// stays error-free)
    let currentAuthorSrc = "";
    const probeImg = (url) => new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im.naturalWidth > 0 ? im.src : "");
      im.onerror = () => resolve("");
      im.src = url + (url.includes("?") ? "&" : "?") + "t=" + Date.now();
    });
    const checkAuthorPhoto = async () => {
      if (!avatarEl || isLocalFile) return;
      let found = await probeImg("Author.png");
      if (!found) found = await probeImg("author.png");
      if (found) {
        if (currentAuthorSrc !== "photo") { avatarEl.src = found; currentAuthorSrc = "photo"; }
      } else if (currentAuthorSrc !== "fallback") {
        avatarEl.src = AUTHOR_FALLBACK_ICON;
        currentAuthorSrc = "fallback";
      }
    };
    if (avatarEl) {
      avatarEl.addEventListener("error", () => { avatarEl.src = AUTHOR_FALLBACK_ICON; currentAuthorSrc = "fallback"; });
      if (!isLocalFile) { checkAuthorPhoto(); setInterval(checkAuthorPhoto, 4000); }
    }

    // Fetch author.txt -> author -> .author (treating hidden dotfiles normally)
    const loadAuthorBio = async () => {
      if (!bioEl || isLocalFile) return;
      for (const candidate of ["author.txt", "author", ".author"]) {
        try {
          const res = await fetch(candidate, { cache: "no-store" });
          if (res.ok) {
            const txt = (await res.text()).trim();
            if (txt) { bioEl.textContent = txt; return; }
          }
        } catch (_) {}
      }
      bioEl.textContent = "\u201C" + AUTHOR_FALLBACK_BIO + "\u201D";
    };
    loadAuthorBio();

    // Load the complete legal text from the standalone payload or adjacent source file.
    const loadFullLicenseText = async () => {
      let text = "";
      const embedded = document.getElementById("licenseData");
      if (embedded) {
        try { text = JSON.parse(embedded.textContent || '""'); } catch (_) {}
      }
      if (!text && !isLocalFile) {
        try { const res = await fetch("LICENSES.txt", { cache: "no-store" }); if (res.ok) text = await res.text(); } catch (_) {}
      }
      if (licenseFullTextEl) licenseFullTextEl.textContent = text || "Full licence text is unavailable in this copy.";
      if (text) {
        const matched = APP_LICENSE_CANDIDATES.filter((k) => LICENSE_PATTERNS[k] && LICENSE_PATTERNS[k].test(text));
        if (matched.length) renderLicenseLinks(matched);
      }
    };
    loadFullLicenseText();

    // Online-only Ads controls (off by default; non-blocking bottom-right slide-in)
    const adsCtrl = document.getElementById("adsCtrl");
    const adsToggle = document.getElementById("adsToggle");
    const adsUrlInput = document.getElementById("adsUrlInput");
    const adPanel = document.getElementById("adPanel");
    const adFrame = document.getElementById("adFrame");
    if (!adsCtrl || !adsToggle || !adsUrlInput || !adPanel || !adFrame) return;
    const adsCompulsory = window.__STANDALONE_ADS_COMPULSORY === true;
    const adsSwitch = adsCtrl.querySelector(".ads-switch");
    if (adsSwitch) adsSwitch.hidden = adsCompulsory;
    adsToggle.checked = adsCompulsory;
    adsToggle.disabled = adsCompulsory;
    let adTimer = null;
    const safeHttpUrl = (raw) => {
      const s = String(raw || "").trim();
      if (!s) return "";
      try {
        const u = new URL(s);
        return (u.protocol === "https:" || u.protocol === "http:") ? u.href : "";
      } catch (_) { return ""; }
    };
    const hideAdPanel = () => {
      clearTimeout(adTimer);
      adTimer = null;
      adPanel.classList.remove("open");
      adPanel.setAttribute("aria-hidden", "true");
    };
    const showAdPanel = () => {
      if (typeof window.__STANDALONE_NO_ADS !== "undefined" && window.__STANDALONE_NO_ADS) return hideAdPanel();
      const url = safeHttpUrl(adsUrlInput.value);
      if (!(adsCompulsory || adsToggle.checked) || !url) {
        hideAdPanel();
        if (adFrame.src !== "about:blank") adFrame.src = "about:blank";
        return;
      }
      if (adFrame.src !== url) adFrame.src = url;
      adPanel.setAttribute("aria-hidden", "false");
      requestAnimationFrame(() => adPanel.classList.add("open"));
      clearTimeout(adTimer);
      adTimer = setTimeout(hideAdPanel, AD_SHOW_MS);
    };
    adsToggle.addEventListener("change", showAdPanel);
    adsUrlInput.addEventListener("change", showAdPanel);
  }

  async function boot() {
    const problems = [];
    await Promise.all([
      loadDictionary().catch(() => problems.push("The pronunciation dictionary could not be unpacked. Update your browser; words are being guessed from spelling.")),
      loadArtwork()
    ]);
    refreshCustomPronunciations();
    buildShapeUi();
    wireEvents();
    initAboutAndAds();
    setCaptureSource("system");
    setTtsEngine(synth ? "os" : "builtin");
    applyLayout();
    resizeCanvases();
    loadDefaultDemoProject();
    await generateAllSpeech("fit", false);
    refreshOsVoices();
    // Device voices are the default, but some systems have none: fall back to the built-in voice
    setTimeout(() => { if (STATE.ttsEngine === "os" && !STATE.osVoices.length) setTtsEngine("builtin"); }, 1500);
    fitTimelineToView();
    syncAllUI();
    $("splash").remove();
    setInterval(autosave, 3000);
    requestAnimationFrame(mainLoop);
  }
  boot().catch((err) => {
    console.error(err);
    $("splash").textContent = `Lip Sync Studio could not start: ${err.message}`;
  });
