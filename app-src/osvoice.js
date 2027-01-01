  // @BM-16: DEVICE (OS) VOICES: SYNC, CAPTURE, IMPORT
  const synth = window.speechSynthesis || null;
  const TAKES = new Map(); // sentenceId -> { samples, sr, dur, ok, note, bounds }
  let _captureAbort = null;
  let _captureSource = "system";
  let _utterance = null; // held so the browser cannot garbage-collect it mid-sentence
  const delay = (ms, signal) => new Promise((resolve) => {
    const id = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => { clearTimeout(id); resolve(); }, { once: true });
  });

  function refreshOsVoices() {
    if (!synth) { STATE.osVoices = []; renderOsVoiceList(); return; }
    STATE.osVoices = synth.getVoices().slice().sort((a, b) => a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
    renderOsVoiceList();
  }

  function osPref(char) {
    let p = STATE.osVoicePrefs[char.id];
    if (!p) {
      const english = STATE.osVoices.filter((v) => /^en/i.test(v.lang));
      const pool = english.length ? english : STATE.osVoices;
      const idx = Math.max(0, STATE.characters.indexOf(char));
      p = STATE.osVoicePrefs[char.id] = { uri: pool[idx % Math.max(1, pool.length)]?.voiceURI || "", rate: 1, pitch: idx % 2 ? 1.15 : 0.9 };
    }
    return p;
  }

  /** Speaks one cue and reports how long the voice really took and where each word started. */
  function speakWithOs(sentence, signal) {
    return new Promise((resolve, reject) => {
      if (!synth) return reject(new Error("This browser has no speech synthesis."));
      const char = STATE.characters.find((c) => c.id === sentence.charId);
      const pref = osPref(char);
      const text = stripTags(sentence.text);
      if (!text) return resolve({ dur: 0, bounds: [] });
      const u = _utterance = new SpeechSynthesisUtterance(text);
      const voice = STATE.osVoices.find((v) => v.voiceURI === pref.uri);
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      u.rate = clamp(pref.rate || 1, 0.5, 2);
      u.pitch = clamp(pref.pitch || 1, 0, 2);
      if (/<whisper>/i.test(sentence.text)) { u.volume = 0.4; u.pitch *= 0.85; }
      if (/<shout>/i.test(sentence.text)) { u.volume = 1; u.pitch = clamp(u.pitch * 1.2, 0, 2); }
      let t0 = 0, done = false;
      const bounds = [];
      const finish = (err) => {
        if (done) return;
        done = true;
        clearTimeout(startTimer); clearTimeout(endTimer);
        signal?.removeEventListener("abort", onAbort);
        if (err) { synth.cancel(); reject(err); }
        else resolve({ dur: (performance.now() - t0) / 1000, bounds, startedAt: t0 });
      };
      const onAbort = () => finish(new Error("Stopped"));
      signal?.addEventListener("abort", onAbort);
      const startTimer = setTimeout(() => finish(new Error("The voice did not start. Pick another voice and try again.")), 6000);
      const endTimer = setTimeout(() => finish(new Error("The voice did not finish in time.")), 12000 + text.length * 220);
      u.onstart = () => { t0 = performance.now(); clearTimeout(startTimer); };
      u.onboundary = (e) => { if (e.name !== "sentence" && t0) bounds.push({ char: e.charIndex, t: (performance.now() - t0) / 1000 }); };
      u.onend = () => { if (!t0) finish(new Error("The voice produced no sound.")); else finish(); };
      u.onerror = (e) => finish(new Error(`Voice error: ${e.error}`));
      synth.cancel();
      synth.speak(u);
    });
  }

  /** Builds cue timing from a measured duration, snapping words to the boundary events when present. */
  function measuredTiming(sentence, dur, bounds = []) {
    const char = STATE.characters.find((c) => c.id === sentence.charId);
    const T = estimateTiming(sentence.text, char.voice.preset);
    const k = dur / T.dur;
    const words = T.words.map((w) => ({ ...w, start: w.start * k, end: w.end * k }));
    const phones = T.phones.map((p) => ({ ...p, start: p.start * k, end: p.end * k }));
    if (bounds.length >= 2) {
      const plain = stripTags(sentence.text);
      const starts = [...plain.matchAll(/\S+/g)].map((m) => m.index);
      const measured = words.map((w, i) => bounds.find((b) => b.char >= (starts[i] ?? Infinity) && b.char < (starts[i + 1] ?? Infinity))?.t);
      words.forEach((w, i) => {
        const from = measured[i];
        if (from === undefined || from >= dur) return;
        let next = dur;
        for (let j = i + 1; j < words.length; j++) if (measured[j] !== undefined) { next = measured[j]; break; }
        const span = w.end - w.start;
        const newEnd = Math.min(from + span, next);
        const scale = span > 0 ? (newEnd - from) / span : 1;
        phones.filter((p) => p.word === i).forEach((p) => { p.start = from + (p.start - w.start) * scale; p.end = from + (p.end - w.start) * scale; });
        w.start = from; w.end = newEnd;
      });
    }
    return { text: sentence.text, dur, phones, words };
  }

  function setBusy(text) {
    STATE.osIsolatedBusy = Boolean(text);
    $("osBusy").hidden = !text;
    $("osBusyText").textContent = text || "";
    if (!text) $("osBusyText").textContent = "";
    updateSelectionUI();
  }
  function stopOsSpeechAndIsolation() {
    _captureAbort?.abort();
    synth?.cancel();
  }

  async function withCapture(work) {
    if (blockedByLock()) return;
    if (!synth) { makeToast("This browser has no speech synthesis. Use the built-in voice or import a recording.", "error"); return; }
    if (!STATE.sentences.length) { makeToast("Add a dialogue line in Script first.", "error"); return; }
    AUDIO_ENGINE.pause();
    _captureAbort = new AbortController();
    try {
      await work(_captureAbort.signal);
    } catch (err) {
      if (err.message !== "Stopped") makeToast(err.message, "error");
    } finally {
      setBusy("");
      _captureAbort = null;
    }
  }

  /** Method 1: time the voice live, then move cues and mouths to match. No recording needed. */
  const syncToOsVoice = () => withCapture(async (signal) => {
    const lines = STATE.sentences.slice().sort((a, b) => a.start - b.start).map((s) => ({ ...s }));
    const measured = [];
    for (let i = 0; i < lines.length; i++) {
      if (signal.aborted) return;
      setBusy(`Measuring line ${i + 1} of ${lines.length}…`);
      measured.push(await speakWithOs(lines[i], signal));
      await delay(150, signal);
    }
    if (signal.aborted) return;
    pushHistory();
    let prevOld = 0, prevNew = 0;
    lines.forEach((s, i) => {
      const gap = i ? Math.max(0.12, s.start - prevOld) : s.start;
      prevOld = s.end;
      const dur = Math.max(0.2, measured[i].dur - 0.05);
      s.start = prevNew + gap;
      s.end = prevNew = s.start + dur;
      s.timing = measuredTiming(s, dur, measured[i].bounds);
    });
    const duration = prevNew + 0.5;
    STATE.sentences = lines;
    AUDIO_ENGINE.use(AUDIO_ENGINE.silence(duration), "device_voice_sync.wav", false);
    alignSentencesToTimeline();
    setLiveVoice(true);
    fitTimelineToView();
    syncAllUI();
    const words = measured.some((m) => m.bounds.length > 1) ? "Word positions came from the voice itself." : "This voice reports no word positions, so words are spread by their sounds.";
    makeToast(`Synced ${lines.length} lines. ${words} Press play to hear them.`, "success");
  });

  function setLiveVoice(on_) {
    STATE.liveVoice = on_;
    $("chkLiveVoice").checked = on_;
    AUDIO_ENGINE.setMuted(on_);
    if (!on_) synth?.cancel();
  }
  let _liveCursor = 0;
  /** Called from the main loop: speak each cue as the playhead reaches it. */
  function driveLiveVoice(t) {
    if (!STATE.liveVoice || !synth || STATE.osIsolatedBusy) return;
    for (const s of STATE.sentences) {
      if (s.start >= _liveCursor && s.start <= t) speakWithOs(s).catch(() => {});
    }
    _liveCursor = t + 1e-4;
  }

  const readAllAloud = () => withCapture(async (signal) => {
    const lines = STATE.sentences.slice().sort((a, b) => a.start - b.start);
    for (let i = 0; i < lines.length && !signal.aborted; i++) {
      setBusy(`Reading line ${i + 1} of ${lines.length}…`);
      await speakWithOs(lines[i], signal);
      await delay(900, signal);
    }
  });

  const RAW_AUDIO = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
  async function openCaptureStream() {
    const md = navigator.mediaDevices;
    if (_captureSource === "system") {
      if (!md?.getDisplayMedia) throw new Error("This browser cannot capture system audio. Choose Microphone, or import a recording.");
      const stream = await md.getDisplayMedia({ video: true, audio: { ...RAW_AUDIO, suppressLocalAudioPlayback: false }, systemAudio: "include" });
      if (!stream.getAudioTracks().length) {
        stream.getTracks().forEach((t) => t.stop());
        throw new Error("No audio was shared. Choose “Entire screen” and switch on “Share system audio”.");
      }
      return stream;
    }
    if (!md?.getUserMedia) throw new Error("This browser cannot use the microphone here. Import a recording instead.");
    return md.getUserMedia({ audio: RAW_AUDIO });
  }

  /** Cuts leading and trailing quiet, using the start of the take as the noise floor. */
  function trimSilence(data, sr) {
    const hop = Math.round(sr * 0.01);
    const env = [];
    for (let i = 0; i < data.length; i += hop) {
      let peak = 0;
      for (let j = i; j < Math.min(data.length, i + hop); j++) peak = Math.max(peak, Math.abs(data[j]));
      env.push(peak);
    }
    const top = Math.max(0, ...env);
    // Quietest of the lead-in and the whole take, so speech that starts at once is not mistaken for noise
    const lead = env.slice(0, 12).sort((a, b) => a - b)[6] || 0;
    const noise = Math.min(lead, env.slice().sort((a, b) => a - b)[Math.floor(env.length * 0.1)] || 0);
    const thresh = Math.max(Math.min(noise * 2.5, top * 0.25), top * 0.04, 0.004);
    const first = env.findIndex((v) => v > thresh);
    let last = env.length - 1;
    while (last > 0 && env[last] <= thresh) last--;
    if (first < 0 || top < 0.012) return null;
    const a = Math.max(0, (first - 2) * hop), b = Math.min(data.length, (last + 4) * hop);
    return { data: data.slice(a, b), offset: a / sr, top };
  }

  async function recordOneTake(stream, sentence, signal) {
    const audio = new MediaStream(stream.getAudioTracks());
    const recorder = new MediaRecorder(audio);
    const chunks = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise((r) => { recorder.onstop = r; });
    recorder.start();
    const recStart = performance.now();
    let spoken;
    try {
      await delay(260, signal);
      spoken = await speakWithOs(sentence, signal);
      await delay(380, signal);
    } finally {
      if (recorder.state !== "inactive") recorder.stop();
    }
    await stopped;
    const decoded = await AUDIO_ENGINE.decode(new Blob(chunks, { type: recorder.mimeType }));
    const trimmed = trimSilence(AUDIO_ENGINE.mono(decoded), decoded.sampleRate);
    if (!trimmed) {
      return { ok: false, note: _captureSource === "system" ? "Silent. This voice may bypass system audio: try Microphone or Import." : "Silent. Turn the volume up and use speakers, not headphones." };
    }
    const samples = resampleLinear(trimmed.data, decoded.sampleRate / TTS_SR);
    // Word boundaries are relative to speech onset; the trim offset removes recorder lead-in
    const lead = trimmed.offset - (spoken.startedAt - recStart) / 1000;
    const bounds = spoken.bounds.map((b) => ({ ...b, t: Math.max(0, b.t - Math.max(0, lead)) }));
    return { ok: true, samples, dur: samples.length / TTS_SR, bounds, note: trimmed.top >= 0.99 ? "Loud: may be clipped" : "Recorded" };
  }

  const recordTakes = (ids) => withCapture(async (signal) => {
    setBusy("Choose what to share…");
    const stream = await openCaptureStream();
    try {
      const lines = STATE.sentences.filter((s) => !ids || ids.includes(s.id)).sort((a, b) => a.start - b.start);
      let silent = 0;
      for (let i = 0; i < lines.length && !signal.aborted; i++) {
        setBusy(`Recording line ${i + 1} of ${lines.length}. Keep quiet…`);
        const take = await recordOneTake(stream, lines[i], signal);
        if (signal.aborted) break;
        TAKES.set(lines[i].id, take);
        renderTakeList();
        if (!take.ok && ++silent >= 2) throw new Error(take.note);
      }
    } finally {
      stream.getTracks().forEach((t) => t.stop());
    }
  });

  /** Method 3: split an imported recording at its pauses, one piece per line. */
  async function importTakeRecording(file) {
    if (blockedByLock()) return;
    const lines = STATE.sentences.slice().sort((a, b) => a.start - b.start);
    if (!lines.length) { makeToast("Add a dialogue line in Script first.", "error"); return; }
    let decoded;
    try { decoded = await AUDIO_ENGINE.decode(file); }
    catch (_) { makeToast("That file could not be decoded as audio.", "error"); return; }
    const data = AUDIO_ENGINE.mono(decoded), sr = decoded.sampleRate;
    const regions = detectSpeechRegions(data, sr, 0.3);
    if (!regions.length) { makeToast("No speech found in that recording.", "error"); return; }
    const found = regions.length;
    while (regions.length > lines.length) { // join across the shortest pause
      let best = 1;
      for (let i = 2; i < regions.length; i++) if (regions[i][0] - regions[i - 1][1] < regions[best][0] - regions[best - 1][1]) best = i;
      regions[best - 1][1] = regions[best][1];
      regions.splice(best, 1);
    }
    while (regions.length < lines.length) { // cut the longest piece at its quietest point
      let long = 0;
      regions.forEach((r, i) => { if (r[1] - r[0] > regions[long][1] - regions[long][0]) long = i; });
      const [a, b] = regions[long];
      let cut = (a + b) / 2, quiet = Infinity;
      for (let t = a + (b - a) * 0.2; t < b - (b - a) * 0.2; t += 0.02) {
        let e = 0;
        for (let i = Math.floor(t * sr); i < Math.floor((t + 0.04) * sr); i++) e += (data[i] || 0) ** 2;
        if (e < quiet) { quiet = e; cut = t + 0.02; }
      }
      regions.splice(long, 1, [a, cut], [cut, b]);
    }
    TAKES.clear();
    lines.forEach((s, i) => {
      const [a, b] = regions[i];
      const piece = data.slice(Math.max(0, Math.floor((a - 0.02) * sr)), Math.min(data.length, Math.ceil((b + 0.05) * sr)));
      const samples = resampleLinear(piece, sr / TTS_SR);
      TAKES.set(s.id, { ok: true, samples, dur: samples.length / TTS_SR, bounds: [], note: `From ${file.name}` });
    });
    renderTakeList();
    document.querySelector('[data-group="voice-os-takes"]').open = true;
    makeToast(found === lines.length ? `Split into ${lines.length} takes.` : `Found ${found} sections for ${lines.length} lines. Check each take before placing.`, found === lines.length ? "success" : "info");
  }

  /** Lays the takes onto the timeline as a preview. */
  function placeTakes() {
    if (blockedByLock()) return;
    const lines = STATE.sentences.slice().sort((a, b) => a.start - b.start).map((s) => ({ ...s }));
    const good = lines.filter((s) => TAKES.get(s.id)?.ok);
    if (!good.length) { makeToast("Record or import at least one take first.", "error"); return; }
    const fit = $("chkFitTakes").checked;
    const orig = AUDIO_ENGINE.buffer;
    const base = resampleLinear(AUDIO_ENGINE.mono(orig), orig.sampleRate / TTS_SR);
    const pieces = [];
    let prevEnd = -1;
    for (const s of lines) {
      const take = TAKES.get(s.id);
      const slot = s.end - s.start;
      let samples, stretch = 1;
      if (take?.ok) {
        samples = take.samples;
        if (fit && take.dur > slot * 1.05) {
          stretch = Math.max(slot / take.dur, 1 / 1.35);
          samples = timeStretch(samples, TTS_SR, stretch);
        }
      } else samples = base.slice(Math.floor(s.start * TTS_SR), Math.ceil(s.end * TTS_SR)); // keep what was there
      const start = Math.max(s.start, prevEnd + 0.08);
      const dur = Math.max(0.2, samples.length / TTS_SR);
      s.start = start;
      s.end = prevEnd = start + dur;
      if (take?.ok) s.timing = measuredTiming(s, dur, take.bounds.map((b) => ({ ...b, t: b.t * stretch })));
      pieces.push({ at: start, samples });
    }
    const data = new Float32Array(Math.ceil(Math.max(STATE.duration, prevEnd + 0.3) * TTS_SR));
    for (const p of pieces) mixInto(data, p.samples, Math.round(p.at * TTS_SR));
    softLimit(data);
    setLiveVoice(false);
    startPreview({ buffer: AUDIO_ENGINE.bufferFrom(data, TTS_SR), sentences: lines, label: `${good.length} recorded take${good.length === 1 ? "" : "s"}`, startSec: 0, endSec: prevEnd, effectsIncluded: false });
    fitTimelineToView();
  }

  function playSamples(samples, sr = TTS_SR) {
    const ctx = AUDIO_ENGINE.ensureContext();
    const src = ctx.createBufferSource();
    src.buffer = AUDIO_ENGINE.bufferFrom(samples, sr);
    src.connect(ctx.destination);
    src.start();
  }

  function setCaptureSource(source) {
    _captureSource = source;
    $("btnSourceSystem").setAttribute("aria-pressed", String(source === "system"));
    $("btnSourceMic").setAttribute("aria-pressed", String(source === "mic"));
    $("osSourceHelp").textContent = source === "system"
      ? "Cleanest result. In the share box pick “Entire screen” and switch on system audio. Works in Chrome and Edge on Windows and ChromeOS; some voices and phones do not allow it."
      : "Records the voice from your speakers. Use a quiet room and no headphones. Echo cancelling is switched off so the voice is not filtered out.";
  }
