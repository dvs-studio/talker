  // @BM-11: BUILT-IN VOICE, VOICE CHANGER & SESSION AUDIO
  const VOICE_PRESETS = Object.freeze({
    natural:  { speed: 1.0,  pitchSt: 0,   formant: 1.0,  modDepth: 0,  drive: 0 },
    baritone: { speed: 0.95, pitchSt: -4,  formant: 0.88, modDepth: 0,  drive: 8 },
    alto:     { speed: 1.05, pitchSt: 4,   formant: 1.14, modDepth: 0,  drive: 0 },
    deep:     { speed: 0.9,  pitchSt: -8,  formant: 0.75, modDepth: 0,  drive: 15 },
    helium:   { speed: 1.1,  pitchSt: 9,   formant: 1.4,  modDepth: 0,  drive: 0 },
    robot:    { speed: 1.0,  pitchSt: -2,  formant: 1.0,  modDepth: 70, drive: 40 },
    radio:    { speed: 1.0,  pitchSt: 0,   formant: 1.1,  modDepth: 0,  drive: 55 },
    whisper:  { speed: 0.95, pitchSt: 0,   formant: 1.1,  modDepth: 0,  drive: 0 }
  });

  const lineOptions = (char, rateFactor = 1) => ({
    rate: (char.voice.rate || 1) * rateFactor, pitch: char.voice.pitch || 0, formant: char.voice.formant || 1, sampleRate: TTS_SR
  });
  const speakLine = (text, char, rateFactor = 1) => synthesizeLine(text, char.voice.preset, lineOptions(char, rateFactor));

  /** Engine result -> cue timing, so mouth shapes come from the very phonemes that were rendered. */
  const timingFromRender = (text, r) => ({
    text, dur: r.duration,
    phones: r.phones.map((p) => ({ ph: p.ph, stress: p.stress, word: p.word, start: p.start, end: p.end })),
    words: r.words.map((w) => ({ ...w }))
  });

  function mixInto(dst, src, at, gain = 1) {
    for (let i = 0; i < src.length && at + i < dst.length; i++) if (at + i >= 0) dst[at + i] += src[i] * gain;
  }
  function softLimit(data) {
    let peak = 0;
    for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
    if (peak > 0.97) for (let i = 0; i < data.length; i++) data[i] *= 0.97 / peak;
  }
  const nextFrame = () => new Promise((r) => setTimeout(r, 0));

  /** Renders every line. Returns the audio and retimed cues without touching the project. */
  async function renderScript(mode = "fit") {
    const lines = STATE.sentences.slice().sort((a, b) => a.start - b.start).map((s) => ({ ...s }));
    const rendered = [];
    const lastEnd = new Map(); // per character
    let prevOld = 0, prevNew = 0;
    for (const s of lines) {
      const char = STATE.characters.find((c) => c.id === s.charId);
      if (!char) continue;
      let r = speakLine(s.text, char);
      let start = s.start;
      if (mode === "fit") {
        const factor = clamp(r.duration / Math.max(0.2, s.end - s.start), 0.88, 1.6);
        if (Math.abs(factor - 1) > 0.03) r = speakLine(s.text, char, factor);
        start = Math.max(s.start, (lastEnd.get(s.charId) ?? -1) + 0.08);
      } else {
        const gap = Math.max(0.12, s.start - prevOld);
        start = rendered.length ? prevNew + gap : s.start;
      }
      prevOld = s.end;
      s.start = Number(start.toFixed(4));
      s.end = Number((start + r.duration).toFixed(4));
      s.timing = timingFromRender(s.text, r);
      prevNew = s.end;
      lastEnd.set(s.charId, s.end);
      rendered.push({ s, r });
      await nextFrame();
    }
    const end = Math.max(1, ...rendered.map(({ s }) => s.end));
    const duration = mode === "fit" ? Math.max(STATE.duration, end + 0.25) : end + 0.5;
    const data = new Float32Array(Math.ceil(duration * TTS_SR));
    for (const { s, r } of rendered) mixInto(data, r.samples, Math.round(s.start * TTS_SR));
    softLimit(data);
    return { buffer: AUDIO_ENGINE.bufferFrom(data, TTS_SR), sentences: rendered.map((x) => x.s) };
  }

  async function generateAllSpeech(mode = $("ttsTiming").value, record = true) {
    if (STATE.pendingBake) {
      const name = STATE.pendingBake.label || "Pending preview";
      makeToast(`Preview pending: "${name}". Apply or discard it before generating all lines.`, "info", [
        { label: "Apply", cls: "btn-primary", onClick: () => { applyPendingBake(); generateAllSpeech(mode, record); } },
        { label: "Discard", cls: "btn-danger", onClick: () => { discardPendingBake(); generateAllSpeech(mode, record); } }
      ]);
      return;
    }
    if (blockedByLock()) return;
    if (!STATE.sentences.length) { makeToast("Add a dialogue line in Script first.", "error"); return; }
    const before = record ? takeEntry() : null;
    const btn = $("btnBakeTts");
    btn.disabled = true;
    try {
      const out = await renderScript(mode);
      if (before) pushHistory(before);
      STATE.sentences = out.sentences;
      AUDIO_ENGINE.use(out.buffer, `${safeFileName(STATE.projectName)}_voice.wav`);
      alignSentencesToTimeline();
      if (record) {
        fitTimelineToView();
        syncAllUI();
        makeToast(`Generated ${out.sentences.length} line${out.sentences.length === 1 ? "" : "s"}. Press play.`, "success");
      }
    } catch (err) {
      console.error(err);
      makeToast(`Speech generation failed: ${err.message}`, "error");
    } finally {
      btn.disabled = false;
    }
  }

  function makeDistortionCurve(amount) {
    const k = amount * 0.9, n = 256, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = k <= 0.1 ? x : ((1 + k * 0.12) * x) / (1 + k * 0.12 * Math.abs(x));
    }
    return curve;
  }

  /** Voice changer. Speed keeps pitch, pitch keeps length; tone, modulation and drive are filters. */
  async function applyVoiceModulatorToBuffer(source, cfg = STATE.voiceMod) {
    const sr = source.sampleRate;
    const speed = clamp(cfg.speed || 1, 0.5, 2);
    const semis = clamp(cfg.pitchSt || 0, -12, 12);
    const ratio = Math.pow(2, semis / 12);
    let data = AUDIO_ENGINE.mono(source);
    data = timeStretch(data, sr, ratio / speed);
    if (semis) data = resampleLinear(data, ratio);
    const off = new OfflineAudioContext(1, Math.max(1, data.length), sr);
    const src = off.createBufferSource();
    src.buffer = AUDIO_ENGINE.bufferFrom(data, sr);
    let node = src;
    const chain = (next) => { node.connect(next); node = next; };
    const biquad = (type, frequency, gain = 0, Q = 1) => {
      const f = off.createBiquadFilter();
      f.type = type; f.frequency.value = clamp(frequency, 40, sr * 0.45); f.gain.value = gain; f.Q.value = Q;
      chain(f);
    };
    const formant = clamp(cfg.formant || 1, 0.65, 1.55);
    biquad("highpass", cfg.preset === "radio" ? 360 : cfg.preset === "whisper" ? 900 : 60);
    if (formant !== 1 || cfg.preset !== "natural") {
      biquad("peaking", 520 * formant, formant === 1 ? 3 : 6, 1.4);
      biquad("peaking", 1850 * formant, cfg.preset === "whisper" ? 12 : 5, 1.8);
    }
    if (cfg.preset === "radio") biquad("lowpass", 3400);
    if (cfg.drive > 0) {
      const shaper = off.createWaveShaper();
      shaper.curve = makeDistortionCurve(cfg.drive);
      shaper.oversample = "2x";
      chain(shaper);
    }
    if (cfg.modDepth > 2) {
      const amp = off.createGain(), lfo = off.createOscillator(), depth = off.createGain();
      lfo.type = cfg.preset === "robot" ? "square" : "sine";
      lfo.frequency.value = cfg.preset === "robot" ? 44 : 11;
      depth.gain.value = clamp(cfg.modDepth / 100, 0, 1) * 0.48;
      lfo.connect(depth); depth.connect(amp.gain); lfo.start(0);
      chain(amp);
    }
    node.connect(off.destination);
    src.start(0);
    const out = await off.startRendering();
    softLimit(out.getChannelData(0));
    return out;
  }

  async function applyVoiceChanger() {
    if (blockedByLock() || !AUDIO_ENGINE.buffer) return;
    const before = takeEntry();
    const oldDuration = STATE.duration;
    const out = await applyVoiceModulatorToBuffer(AUDIO_ENGINE.buffer, STATE.voiceMod);
    pushHistory(before);
    const k = out.duration / Math.max(0.01, AUDIO_ENGINE.buffer.duration);
    AUDIO_ENGINE.use(out, `${safeFileName(STATE.projectName)}_${STATE.voiceMod.preset}.wav`);
    if (Math.abs(STATE.duration / oldDuration - 1) > 0.005) {
      STATE.sentences.forEach((s) => { s.start *= k; s.end *= k; });
      STATE.manualBlinks.forEach((m) => { m.time *= k; });
      STATE.characters.forEach((c) => {
        c.visemes.forEach((v) => { v.start *= k; v.end *= k; });
        normalizeCharacterVisemes(c);
      });
      STATE.sentences.forEach((s) => (s.phrases || []).forEach((p) => {
        p.start *= k; p.end *= k;
        p.words.forEach((w) => { w.start *= k; w.end *= k; });
      }));
      fitTimelineToView();
    }
    syncAllUI();
    makeToast("Voice changer applied. Undo restores the original.", "success");
  }

  // @BM-14: PREVIEW BEFORE COMMIT (insert, dub, captured takes)
  /** Shows new audio and cues on the timeline without committing them. */
  function startPreview({ buffer, sentences, label, startSec, endSec, effectsIncluded }) {
    const before = takeEntry();
    AUDIO_ENGINE.use(buffer, STATE.audioName, false);
    if (sentences) { STATE.sentences = sentences; alignSentencesToTimeline(); }
    STATE.pendingBake = { before, label, startSec, endSec: Math.min(endSec, STATE.duration), effectsIncluded };
    STATE.effectLayer = null;
    STATE.playhead = startSec;
    syncAllUI();
    makeToast("Preview ready. Listen, then Apply or Discard.");
  }

  function applyPendingBake() {
    if (!STATE.pendingBake) return;
    const pb = STATE.pendingBake;
    let buffer = AUDIO_ENGINE.buffer;
    if (STATE.effectLayer) {
      const sr = buffer.sampleRate, eff = STATE.effectLayer.buffer;
      const data = new Float32Array(Math.max(buffer.length, eff.length));
      data.set(AUDIO_ENGINE.mono(buffer));
      mixInto(data, eff.getChannelData(0), 0, 0.92);
      softLimit(data);
      buffer = AUDIO_ENGINE.bufferFrom(data, sr);
    }
    AUDIO_ENGINE.pause();
    pushHistory(pb.before);
    STATE.pendingBake = null;
    STATE.effectLayer = null;
    AUDIO_ENGINE.use(buffer, `${safeFileName(STATE.projectName)}_mix.wav`);
    syncAllUI();
    makeToast("Applied to the timeline.", "success");
  }

  function discardPendingBake() {
    if (!STATE.pendingBake) return;
    AUDIO_ENGINE.pause();
    const pb = STATE.pendingBake;
    STATE.pendingBake = null;
    STATE.effectLayer = null;
    restoreEntry(pb.before);
    makeToast("Preview discarded.");
  }

  /** Replaces [startSec, endSec) of the current audio with `insert`, crossfading both joins. */
  function spliceAudio(insert, startSec, endSec) {
    const sr = TTS_SR;
    const orig = AUDIO_ENGINE.buffer;
    const base = resampleLinear(AUDIO_ENGINE.mono(orig), orig.sampleRate / sr);
    const s = Math.round(startSec * sr);
    const n = insert.length;
    const e = Math.max(Math.round(endSec * sr), s + n);
    const out = new Float32Array(Math.max(base.length, s + n));
    out.set(base);
    const fade = Math.min(Math.round(0.02 * sr), n >> 2);
    for (let i = s; i < Math.min(e, out.length); i++) {
      const j = i - s;
      const edge = Math.min(j, e - 1 - i);
      const mix = edge < fade ? 0.5 - 0.5 * Math.cos((Math.PI * edge) / Math.max(1, fade)) : 1;
      out[i] = out[i] * (1 - mix) + (j < n ? insert[j] : 0) * mix;
    }
    softLimit(out);
    return AUDIO_ENGINE.bufferFrom(out, sr);
  }

  async function startBakePreview(mode) {
    if (blockedByLock() || !AUDIO_ENGINE.buffer) return;
    const char = getActiveCharacter();
    const typed = $("ttsInsertText").value.trim();
    let startSec, endSec, insert, text = typed, timing = null, label;

    if (mode === "dub") {
      const range = STATE.selectionRange;
      if (!range) { makeToast("Select a phrase or word on the timeline first.", "error"); return; }
      startSec = range.start;
      endSec = Math.max(startSec + 0.2, range.end);
      const slot = endSec - startSec;
      if (STATE.dubAudioBuffer) {
        const clip = STATE.dubAudioBuffer;
        const x = resampleLinear(AUDIO_ENGINE.mono(clip), clip.sampleRate / TTS_SR);
        insert = timeStretch(x, TTS_SR, clamp((slot * TTS_SR) / x.length, 0.7, 1.45)).slice(0, Math.round(slot * TTS_SR));
        label = `Clip over selection (${STATE.dubAudioName})`;
      } else {
        const fallback = range.kind === "viseme" ? "" : STATE.sentences.flatMap((s) => s.phrases || []).flatMap((p) => [p, ...p.words]).find((x) => x.id === range.id)?.text;
        text = typed || fallback || "";
        if (!text) { makeToast("Type the words to speak first.", "error"); return; }
        let r = speakLine(text, char);
        r = speakLine(text, char, clamp(r.duration / slot, 0.8, 1.6));
        insert = r.samples.length > slot * TTS_SR ? timeStretch(r.samples, TTS_SR, (slot * TTS_SR) / r.samples.length) : r.samples;
        timing = timingFromRender(text, r);
        label = "Speech over selection";
      }
    } else {
      if (!text) { makeToast("Type the words to speak first.", "error"); return; }
      const raw = Number($("ttsStartInput").value) || 0;
      startSec = clamp(STATE.timeDisplayUnit === "f" ? raw / STATE.fps : raw, 0, Math.max(0, STATE.duration - 0.05));
      const r = speakLine(text, char);
      insert = r.samples;
      endSec = startSec + r.duration;
      timing = timingFromRender(text, r);
      label = "Inserted speech";
    }

    const buffer = spliceAudio(insert, startSec, endSec);
    let sentences = null;
    if (timing) {
      const span = insert.length / TTS_SR;
      // Cues fully covered by the new speech are replaced; partly covered ones are trimmed
      sentences = STATE.sentences.filter((s) => !(s.charId === char.id && s.start >= startSec - 0.05 && s.end <= startSec + span + 0.05)).map((s) => {
        if (s.charId !== char.id || s.end <= startSec || s.start >= startSec + span) return { ...s };
        return s.start < startSec ? { ...s, end: startSec } : { ...s, start: startSec + span };
      }).filter((s) => s.end - s.start > 0.12);
      sentences.push({ id: uid("s"), charId: char.id, start: startSec, end: startSec + span, text, timing, phrases: [] });
    }
    startPreview({ buffer, sentences, label, startSec, endSec, effectsIncluded: Boolean(timing) });
  }

  // @BM-17: TEMPORARY EFFECTS LAYER (for voices that cannot laugh, sigh or gasp)
  let _effectPreviewSource = null;
  function stopEffectPreviewPlayback() {
    if (!_effectPreviewSource) return;
    try { _effectPreviewSource.stop(); _effectPreviewSource.disconnect(); } catch (_) {}
    _effectPreviewSource = null;
  }
  function playEffectPreviewFrom(startSec = 0) {
    stopEffectPreviewPlayback();
    const layer = STATE.effectLayer;
    if (!layer?.visible) return;
    const ctx = AUDIO_ENGINE.ensureContext();
    const src = ctx.createBufferSource();
    src.buffer = layer.buffer;
    src.connect(ctx.destination);
    src.start(0, clamp(startSec, 0, Math.max(0, layer.buffer.duration - 0.01)));
    _effectPreviewSource = src;
  }

  function buildTemporaryEffectLayer() {
    if (!STATE.pendingBake) return;
    const sr = TTS_SR;
    const data = new Float32Array(Math.ceil(STATE.duration * sr));
    const regions = [];
    for (const s of STATE.sentences) {
      const char = STATE.characters.find((c) => c.id === s.charId);
      for (const ef of extractEffectsAndCleanText(s.text).effects) {
        if (STYLE_TAGS.has(ef.tag)) continue;
        const e = synthEffect(ef.tag, TTS_VOICES[char?.voice.preset] || TTS_VOICES.adam);
        if (!e.duration) continue;
        const start = s.start + clamp(ef.ratio, 0, 0.9) * (s.end - s.start);
        mixInto(data, e.samples, Math.round(start * sr));
        regions.push({ tag: ef.tag, start, end: start + e.duration });
      }
    }
    if (!regions.length) { makeToast("No <laugh>, <sigh> or similar tags in the script."); return; }
    const buffer = AUDIO_ENGINE.bufferFrom(data, sr);
    STATE.effectLayer = { visible: true, buffer, peaks: computePeaks(buffer), regions };
    updateBakeBannerUI();
  }

  function toggleEffectLayerVisibility() {
    if (!STATE.effectLayer) return;
    STATE.effectLayer.visible = !STATE.effectLayer.visible;
    if (!STATE.effectLayer.visible) stopEffectPreviewPlayback();
    updateBakeBannerUI();
    updateSelectionUI();
  }

  function updateBakeBannerUI() {
    const pb = STATE.pendingBake, layer = STATE.effectLayer;
    $("bakePreviewBanner").classList.toggle("open", Boolean(pb));
    if (!pb) return;
    const lock = layer && !layer.visible ? "Effects hidden, editing unlocked" : "Preview (editing locked)";
    $("bakeBannerText").textContent = `${lock}: ${pb.label}, ${formatUnit(pb.startSec)} to ${formatUnit(pb.endSec)}`;
    $("btnFillerBuildEffects").hidden = Boolean(layer) || pb.effectsIncluded || !STATE.sentences.some((s) => /<[a-z]+>/i.test(s.text));
    $("btnToggleEffectEye").hidden = !layer;
    $("btnMixDownEffects").hidden = !layer;
    $("btnApplyBake").hidden = Boolean(layer);
    if (layer) {
      $("btnToggleEffectEye").setAttribute("aria-pressed", String(layer.visible));
      $("effectEyeLabel").textContent = layer.visible ? "Hide effects" : "Show effects";
    }
  }
