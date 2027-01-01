// @AS-06: TRANSPORT, RECORDING, ACTIONS AND PANELS
const escapeHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeName = () => S.name.replace(/[^a-zA-Z0-9._-]+/g, "_") || "mix";
const tick = () => new Promise((r) => setTimeout(r, 30));

function toast(text, kind = "info") {
  const el = document.createElement("div");
  el.className = `toast ${kind}`; el.textContent = text;
  $("toasts").append(el);
  setTimeout(() => el.remove(), kind === "error" ? 7000 : 3500);
}
function askUser(text, yes = "OK") {
  return new Promise((resolve) => {
    $("askText").textContent = text; $("askYes").textContent = yes; $("ask").classList.add("open");
    const done = (v) => { $("ask").classList.remove("open"); resolve(v); };
    $("askYes").onclick = () => done(true); $("askNo").onclick = () => done(false);
  });
}
/** Runs slow work behind a blocking notice so a second tap cannot overlap it. */
async function busy(label, fn) {
  if ($("busy").classList.contains("open")) return;
  $("busyText").textContent = label; $("busy").classList.add("open");
  await tick();
  try { return await fn(); }
  catch (e) { console.error(e); toast(e.message || String(e), "error"); }
  finally { $("busy").classList.remove("open"); }
}
function download(data, name, type = "application/octet-stream") {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const pickFiles = (accept, multiple) => new Promise((resolve) => {
  const i = $("filePick");
  i.value = ""; i.accept = accept; i.multiple = multiple;
  i.onchange = () => resolve([...i.files]);
  i.click();
});

// ---- Transport -------------------------------------------------------------
let voices = [], master = null, playFrom = 0, playStart = 0, playTo = 0, looping = null;
function scheduleMix(from) {
  const ac = ctx(), when = ac.currentTime + 0.03;
  master = ac.createGain(); master.connect(ac.destination);
  const audible = new Set(audibleTracks(S.tracks).map((t) => t.id));
  voices = [];
  for (const tr of S.tracks) {
    const bus = ac.createGain(), pan = ac.createStereoPanner();
    bus.gain.value = audible.has(tr.id) ? dbToGain(tr.gain) : 0; pan.pan.value = tr.pan;
    bus.connect(pan).connect(master);
    voices.push({ trackId: tr.id, bus, pan, nodes: [] });
    for (const c of tr.clips) {
      if (clipEnd(c) <= from) continue;
      const src = SOURCES.get(c.src), buf = ac.createBuffer(src.data.length, src.data[0].length, S.sr);
      src.data.forEach((d, i) => buf.copyToChannel(d, i));
      const node = ac.createBufferSource(), g = ac.createGain(), skip = Math.max(0, from - c.start), at = when + Math.max(0, c.start - from);
      node.buffer = buf; node.connect(g).connect(bus);
      // fade envelope as a sampled curve, so overlapping fade-in and fade-out behave like the export
      const n = Math.max(2, Math.min(2000, Math.ceil((c.len - skip) * 100))), curve = new Float32Array(n);
      for (let i = 0; i < n; i++) curve[i] = dbToGain(c.gain || 0) * fadeGain(c, skip + (c.len - skip) * i / (n - 1));
      g.gain.setValueCurveAtTime(curve, at, Math.max(0.001, c.len - skip));
      node.start(at, c.off + skip, c.len - skip);
      voices[voices.length - 1].nodes.push(node);
    }
  }
  playFrom = from; playStart = when;
}
/** Loops [a, b] sample-accurately by rendering it once, entering at `from`. */
function scheduleLoop(a, b, from) {
  const ac = ctx(), when = ac.currentTime + 0.03;
  master = ac.createGain(); master.connect(ac.destination);
  const mix = mixdown(S.tracks, SOURCES, S.sr, a, b), buf = ac.createBuffer(2, mix[0].length, S.sr);
  mix.forEach((d, i) => buf.copyToChannel(d, i));
  const node = ac.createBufferSource();
  node.buffer = buf; node.loop = true; node.connect(master); node.start(when, from - a);
  voices = [{ trackId: null, nodes: [node] }];
  looping = { a, len: buf.duration }; playFrom = from; playStart = when;
}
function liveMix() {
  const audible = new Set(audibleTracks(S.tracks).map((t) => t.id));
  for (const v of voices) { const t = S.tracks.find((x) => x.id === v.trackId); if (t) { v.bus.gain.value = audible.has(t.id) ? dbToGain(t.gain) : 0; v.pan.pan.value = t.pan; } }
}
function play(from = S.playhead) {
  if (rec) return;
  stop();
  stopPreview();
  ctx().resume();
  const r = S.range;
  if (r && (from < r.a || from >= r.b - 0.02)) from = r.a;
  playTo = r ? r.b : projectEnd();
  if (from >= playTo - 0.02) from = r ? r.a : 0;
  if (playTo <= 0) return;
  if (S.loop) scheduleLoop(r ? r.a : 0, playTo, from);
  else scheduleMix(from);
  S.playing = true; S.playhead = from;
  renderTransport();
}
function stop() {
  for (const v of voices) for (const n of v.nodes) { try { n.stop(); } catch (_) {} }
  master?.disconnect(); master = null; voices = []; looping = null;
  if (S.playing) { S.playing = false; renderTransport(); }
}
function seek(t) { const was = S.playing; stop(); S.playhead = Math.max(0, t); if (was) play(); redraw(); renderTransport(); }
function frame() {
  if (S.playing) {
    const t = playFrom + Math.max(0, ctx().currentTime - playStart);
    if (looping) S.playhead = looping.a + ((t - looping.a) % looping.len);
    else if (!rec && t >= playTo) { stop(); S.playhead = playTo; }
    else S.playhead = t;
    if (xOf(S.playhead) > cssW - 40 || xOf(S.playhead) < 0) S.scrollX = Math.max(0, S.playhead * S.pps - 60);
    redraw();
  }
  $("time").textContent = fmt(S.playhead);
  if (rec) {
    rec.analyser.getFloatTimeDomainData(rec.scope);
    let p = 0; for (const v of rec.scope) p = Math.max(p, Math.abs(v));
    $("meter").style.width = `${Math.min(100, p * 100)}%`;
    if (!S.playing) { S.playhead = rec.at + (performance.now() - rec.t0) / 1000; redraw(); }
  }
  if (needsDraw) { needsDraw = false; draw(); }
  requestAnimationFrame(frame);
}

// ---- Recording -------------------------------------------------------------
let rec = null;
async function toggleRecord() {
  if (rec) { rec.mr.stop(); return; }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast("This browser cannot record here.", "error");
  stop();
  let stream;
  try {
    const clean = $("recClean").checked;
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: clean, noiseSuppression: clean, autoGainControl: clean } });
  } catch (e) { return toast(`Microphone not available: ${e.message}`, "error"); }
  const ac = ctx(); await ac.resume();
  const analyser = ac.createAnalyser(); ac.createMediaStreamSource(stream).connect(analyser);
  let mr;
  try { mr = new MediaRecorder(stream); } catch (e) { stream.getTracks().forEach((t) => t.stop()); return toast(`Recording is not available: ${e.message}`, "error"); }
  const chunks = [], at = S.playhead, trackId = curTrack().id;
  mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  mr.onstop = () => {
    stream.getTracks().forEach((t) => t.stop());
    stop(); rec = null; $("meter").style.width = "0"; renderTransport();
    busy("Saving the recording…", async () => {
      const data = await decodeBytes(new Uint8Array(await new Blob(chunks).arrayBuffer()));
      const offset = (+$("recLatency").value || 0) / 1000;
      edit(() => {
        let track = S.tracks.find((t) => t.id === trackId) || curTrack();
        const src = addSource(data, `Take ${++takeNo}`);
        const clip = makeClip(src, Math.max(0, at - offset));
        clip.off = Math.min(Math.max(0, offset - at), clip.len - MIN_LEN); clip.len -= clip.off;
        // Never stack a take on top of existing audio: use a new track instead.
        if (track.clips.some((c) => c.start < clipEnd(clip) - 0.01 && clipEnd(c) > clip.start + 0.01)) { track = newTrack(`Voice ${S.tracks.length + 1}`); S.tracks.push(track); }
        track.clips.push(clip); S.trackId = track.id; S.clipId = clip.id; S.range = null;
      });
      S.playhead = at; redraw();
      toast("Take added to the timeline.", "success");
    });
  };
  rec = { mr, at, analyser, scope: new Float32Array(analyser.fftSize), t0: performance.now() };
  mr.start();
  if ($("recOverdub").checked && projectEnd() > at) { S.range = null; playTo = Infinity; scheduleMix(at); S.playing = true; }
  renderTransport();
}
let takeNo = 0;

// ---- Actions ----------------------------------------------------------------
const need = (cond, msg) => { if (!cond) toast(msg, "error"); return cond; };
const hasTarget = () => need(S.clipId || S.range, "Select a clip, or drag along the time ruler to select a range.");

async function importFiles(files) {
  if (!files?.length) return;
  for (const file of files) {
    await busy(`Reading ${file.name}…`, async () => {
      if (/\.lsaudio$/i.test(file.name)) return openProject(file);
      if (/\.lsbridge$|\.lsbridge\.json$/i.test(file.name)) return openBridge(file);
      if (/\.(srt|vtt|ass|ssa|lrc|sbv|sub|ttml|xml|txt|json)$/i.test(file.name)) return importSubs(await file.text(), file.name);
      const data = await decodeFile(file);
      edit(() => {
        let track = curTrack();
        if (track.clips.length) { track = newTrack(file.name.replace(/\.[^.]+$/, "").slice(0, 24)); S.tracks.push(track); }
        const clip = makeClip(addSource(data, file.name), files.length > 1 ? 0 : S.playhead);
        track.clips.push(clip); S.trackId = track.id; S.clipId = clip.id;
      });
    });
  }
  fit();
}
function copySelection() {
  if (!hasTarget()) return false;
  const snap = snapshot();
  const list = targetClips().map(({ clip }) => ({ ...clip }));
  const from = S.range ? S.range.a : list[0]?.start;
  Object.assign(S, JSON.parse(snap)); // copying must not leave the clips split
  if (!list.length) return false;
  S.clipboard = { dur: S.range ? S.range.b - S.range.a : list[0].len, clips: list.map((c) => ({ ...c, start: c.start - from })) };
  changed(false);
  return true;
}
/** Sets fades on the clips at the ends of the target: the first clip gets the fade in, the last the fade out. */
function applySelectionFade(mode) {
  if (!hasTarget()) return;
  const len = Math.max(0, +$("fadeLen").value || 0);
  edit(() => {
    const list = targetClips().sort((a, b) => a.clip.start - b.clip.start);
    if (!list.length) return;
    const first = list[0].clip, last = list[list.length - 1].clip;
    if (mode !== "out") first.fadeIn = Math.min(len, first.len);
    if (mode !== "in") last.fadeOut = Math.min(len, last.len);
  });
}
const ACTIONS = {
  split() {
    const t = S.playhead, f = findClip();
    edit(() => (f && t > f.clip.start && t < clipEnd(f.clip) ? splitClip(f.track, f.clip, t) : S.tracks.forEach((tr) => splitTrackAt(tr, t))));
  },
  copy() { if (copySelection()) toast("Copied."); },
  cut() { if (copySelection()) ACTIONS.delete(); },
  paste(at = S.playhead) {
    if (!need(S.clipboard, "Nothing to paste yet.")) return;
    edit(() => { const t = curTrack(); for (const c of S.clipboard.clips) { const n = { ...c, id: uid("c"), start: at + c.start }; t.clips.push(n); S.clipId = n.id; } S.range = null; });
  },
  duplicate() {
    const f = findClip();
    if (!need(f, "Select a clip first.")) return;
    edit(() => { const n = { ...f.clip, id: uid("c"), start: clipEnd(f.clip) }; f.track.clips.push(n); S.clipId = n.id; S.range = null; });
  },
  delete() {
    if (!hasTarget()) return;
    edit(() => { for (const { track, clip } of targetClips()) track.clips.splice(track.clips.indexOf(clip), 1); S.clipId = null; });
  },
  ripple() { // delete and close the gap, on every track, keeping everything in sync
    if (!hasTarget()) return;
    const f = findClip();
    if (!need(S.range || f, "Select a clip or range first.")) return;
    const r = S.range || { a: f.clip.start, b: clipEnd(f.clip) };
    edit(() => { removeRange(r.a, r.b, S.tracks, true); S.range = null; S.clipId = null; });
    seek(r.a);
  },
  insertSilence() {
    const dur = S.range ? S.range.b - S.range.a : +$("silenceLen").value;
    if (!need(dur > 0, "Enter a length in seconds.")) return;
    edit(() => insertTime(S.range ? S.range.a : S.playhead, dur));
    toast(`Added ${dur.toFixed(2)} s of silence on all tracks.`, "success");
  },
  keepRange() {
    if (!need(S.range, "Drag along the time ruler to select a range first.")) return;
    const { a, b } = S.range, t = curTrack();
    edit(() => { splitTrackAt(t, a); splitTrackAt(t, b); t.clips = t.clips.filter((c) => c.start >= a - 1e-6 && clipEnd(c) <= b + 1e-6); S.range = null; });
  },
  fadeInSel() { applySelectionFade("in"); },
  fadeOutSel() { applySelectionFade("out"); },
  fadeBothSel() { applySelectionFade("both"); },
  splitPauses() {
    const f = findClip();
    if (!need(f, "Select a clip first.")) return;
    const regions = detectSpeechRegions(clipAudio(f.clip)[0], S.sr, +$("pauseGap").value);
    if (!need(regions.length, "No separate sounds found.")) return;
    edit(() => {
      const c = f.clip, parts = regions.map(([a, b]) => { const lo = Math.max(0, a - 0.05), hi = Math.min(c.len, b + 0.08); return { ...c, id: uid("c"), start: c.start + lo, off: c.off + lo, len: hi - lo, fadeIn: 0.005, fadeOut: 0.005 }; });
      f.track.clips.splice(f.track.clips.indexOf(c), 1, ...parts); S.clipId = parts[0].id;
    });
    toast(`${regions.length} clips. Silence between them was removed; their timing is unchanged.`, "success");
  },
  join() {
    const t = curTrack();
    const list = S.range ? t.clips.filter((c) => c.start < S.range.b && clipEnd(c) > S.range.a) : t.clips;
    if (!need(list.length > 1, "Join needs two or more clips on the track (or in the range).")) return;
    edit(() => {
      const a = Math.min(...list.map((c) => c.start)), b = Math.max(...list.map(clipEnd));
      const data = mixdown([{ ...t, gain: 0, pan: 0, mute: false, solo: false, clips: list }], SOURCES, S.sr, a, b);
      const stereo = list.some((c) => SOURCES.get(c.src).data.length > 1);
      if (!stereo) { const k = Math.SQRT2; data[0] = data[0].map((v) => v * k); } // undo the centre pan law
      const clip = makeClip(addSource(stereo ? data : [data[0]], "Joined"), a);
      t.clips = t.clips.filter((c) => !list.includes(c)); t.clips.push(clip); S.clipId = clip.id; S.range = null;
    });
  },
  learnNoise() {
    if (!need(S.range || S.clipId, "Select a stretch that contains only the background noise.")) return;
    const snap = snapshot(), parts = targetClips().map(({ clip }) => clipAudio(clip)[0]);
    Object.assign(S, JSON.parse(snap));
    if (!need(parts.length, "No audio in that selection.")) return;
    S.noise = noiseProfile(parts[0]);
    toast("Noise sample stored. Now select the audio to clean and press Reduce noise.", "success");
    changed(false);
  },
  addTrack() { edit(() => { const t = newTrack(`Voice ${S.tracks.length + 1}`); S.tracks.push(t); S.trackId = t.id; }); },
  removeTrack() {
    if (!need(S.tracks.length > 1, "Keep at least one track.")) return;
    edit(() => { const i = S.tracks.indexOf(curTrack()); S.tracks.splice(i, 1); S.trackId = S.tracks[Math.max(0, i - 1)].id; S.clipId = null; });
  },
  addCue() {
    const a = S.range ? S.range.a : S.playhead, b = S.range ? S.range.b : a + 2;
    edit(() => { const c = { id: uid("q"), character: S.cues.at(-1)?.character || "Alex", text: "New line", start: a, end: b }; S.cues.push(c); S.cues.sort((x, y) => x.start - y.start); S.cueId = c.id; });
    showSheet("subs");
  },
  autoCues() {
    const end = projectEnd();
    if (!need(end > 0, "Add some audio first.")) return;
    busy("Finding speech…", async () => {
      const [L] = mixdown(S.tracks, SOURCES, S.sr, 0, end);
      const regions = detectSpeechRegions(L, S.sr, +$("pauseGap").value);
      if (!need(regions.length, "No speech found.")) return;
      if (S.cues.length && !(await askUser("Replace the current subtitle lines with timings found in the audio? Existing text is kept in order.", "Replace"))) return;
      edit(() => { const old = S.cues; S.cues = regions.map(([a, b], i) => ({ id: old[i]?.id || uid("q"), character: old[i]?.character || "Alex", text: old[i]?.text || `Line ${i + 1}`, start: a, end: b })); });
    });
  },
};

// ---- Processing ----------------------------------------------------------------
const num = (id) => +$(id).value;
const FX = {
  normalize: (d) => fxNormalize(d, -1),
  louder: (d) => fxGain(d, 3), quieter: (d) => fxGain(d, -3),
  denoise: (d) => fxDenoise(d, S.noise, num("nrAmount")),
  gate: (d) => fxGate(d, S.sr, num("gateTh")),
  highpass: (d) => fxHighpass(d, S.sr, num("hpFreq")), lowpass: (d) => fxLowpass(d, S.sr, num("lpFreq")),
  dehum: (d) => fxDehum(d, S.sr, num("humFreq")), dc: (d) => fxDcRemove(d),
  eq: (d) => fxLimit(fxEq(d, S.sr, num("eqLow"), num("eqMid"), num("eqHigh")), S.sr, -0.5),
  compress: (d) => fxLimit(fxCompress(d, S.sr, { threshold: num("cpTh"), ratio: num("cpRatio"), makeup: num("cpMakeup") }), S.sr, -0.5),
  limit: (d) => fxLimit(d, S.sr, -1),
  silence: (d) => fxSilence(d), reverse: (d) => fxReverse(d),
  pitch: (d) => fxPitch(d, S.sr, num("pitchSt")), speed: (d) => fxSpeed(d, S.sr, num("speedX")),
  deep: (d) => fxPitch(d, S.sr, -5), chipmunk: (d) => fxPitch(d, S.sr, 7),
  robot: (d) => fxRobot(d, S.sr), radio: (d) => fxRadio(d, S.sr), tremolo: (d) => fxTremolo(d, S.sr),
  echo: (d) => fxEcho(d, S.sr), reverb: (d) => fxReverb(d, S.sr, 0.6, 0.3)
};
function applyFx(name, label) {
  if (!hasTarget()) return;
  busy(`${label}…`, async () => {
    edit(() => {
      const list = targetClips();
      if (!list.length) return toast("No audio in that selection.", "error");
      for (const { clip } of list) replaceAudio(clip, FX[name](clipAudio(clip)), clip.name);
      if (list.length === 1) S.clipId = list[0].clip.id;
    });
    toast(`${label} applied. Undo reverses it.`, "success");
  });
}

// ---- Subtitles: the main app's readers and writers work on this small adapter ------------
const STATE = { fps: 24, characters: [], sentences: [] };
const getActiveCharacter = () => ({ name: "Alex" });
const extractEffectsAndCleanText = (s) => ({ cleanText: String(s).replace(/\s+/g, " ").trim(), effects: [] });
const parseTimerValue = (raw) => String(raw).replace(/s$/, "").split(":").reduce((a, p) => a * 60 + (parseFloat(p) || 0), 0);
function importSubs(text, name) {
  const { format, cues } = parseSubtitlesToCues(text, name, STATE.fps);
  if (!cues.length) throw new Error("No subtitle lines found in that file.");
  edit(() => { S.cues = cues.map((c) => ({ id: uid("q"), character: c.charName, text: c.text, start: c.start, end: c.end })); });
  showSheet("subs");
  toast(`Imported ${cues.length} ${format.toUpperCase()} lines.`, "success");
}
function exportSubs(format) {
  if (!need(S.cues.length, "There are no subtitle lines yet.")) return;
  STATE.characters = [...new Set(S.cues.map((c) => c.character))].map((n) => ({ id: n, name: n }));
  STATE.sentences = S.cues.map((c) => ({ charId: c.character, start: c.start, end: c.end, text: c.text }));
  download(serializeCuesToSubtitle(format, STATE.fps), `${safeName()}.${format}`, "text/plain;charset=utf-8");
}

// ---- Export and handoff -----------------------------------------------------------
function renderMix({ scope, channels, rate }) {
  const r = scope === "range" && S.range ? [S.range.a, S.range.b] : [0, projectEnd()];
  const tracks = scope === "track" ? [{ ...curTrack(), mute: false, solo: false }] : S.tracks;
  if (r[1] - r[0] <= 0) throw new Error("There is nothing to export.");
  let data = mixdown(tracks, SOURCES, S.sr, r[0], r[1]);
  if (channels === 1) data = [data[0].map((v, i) => (v + data[1][i]) * Math.SQRT1_2)];
  if (peakOf(data) > 0.999) data = fxLimit(data, S.sr, -0.3);
  if (rate !== S.sr) data = data.map((d) => resampleLinear(rate < S.sr ? biquad(biquad(d, S.sr, "lowpass", rate * 0.45, 0.54), S.sr, "lowpass", rate * 0.45, 1.31) : d, S.sr / rate));
  return data;
}
function exportAudio() {
  const format = $("expFormat").value, scope = $("expScope").value, channels = +$("expChannels").value;
  let rate = +$("expRate").value || S.sr;
  if (scope === "range" && !need(S.range, "Drag along the time ruler to select a range first.")) return;
  busy(`Writing ${format.toUpperCase()}…`, async () => {
    if (format === "mp3" && ![32000, 44100, 48000].includes(rate)) rate = 44100;
    const data = renderMix({ scope, channels, rate }), name = safeName();
    if (format === "mp3") download(encodeMp3(data, rate, +$("expKbps").value), `${name}.mp3`);
    else if (format === "flac") download(encodeFlac(data, rate), `${name}.flac`, "audio/flac");
    else if (format === "aiff") download(encodeAiff(data, rate), `${name}.aiff`, "audio/aiff");
    else if (format.startsWith("wav")) download(encodeWav(data, rate, +format.slice(3)), `${name}.wav`, "audio/wav");
    else { // converter formats
      const args = { ogg: ["-c:a", "libvorbis", "-q:a", "5"], opus: ["-c:a", "opus", "-strict", "-2", "-b:a", "128k", "-ar", "48000", "-ac", "2"], m4a: ["-c:a", "aac", "-b:a", "192k"], ac3: ["-c:a", "ac3", "-b:a", "192k"], wma: ["-c:a", "wmav2", "-b:a", "192k"] }[format];
      const out = await convert(encodeWav(data, rate, 16), "in.wav", `out.${format}`, args);
      download(out, `${name}.${format}`);
    }
    toast("Exported.", "success");
  });
}
/** One file carrying the mono mix and the timed lines, read by Lip Sync Studio. */
function sendToMain() {
  busy("Preparing the file for Lip Sync Studio…", async () => {
    const data = renderMix({ scope: "all", channels: 1, rate: S.sr });
    const bridge = { format: "lipsync-bridge", version: 1, from: "audio-studio", name: S.name, cues: S.cues, audio: { mime: "audio/wav", data: toBase64(encodeWav(data, S.sr, 16)) } };
    download(JSON.stringify(bridge), `${safeName()}.lsbridge.json`, "application/json");
    toast("Saved. In Lip Sync Studio, open Suite and choose this file.", "success");
  });
}
async function openBridge(file) {
  const b = JSON.parse(await file.text());
  if (b.format !== "lipsync-bridge" || b.version !== 1) throw new Error("Not a Lip Sync bridge file.");
  const data = await decodeBytes(fromBase64(b.audio.data));
  edit(() => {
    const t = newTrack(b.name || "From Lip Sync Studio"), clip = makeClip(addSource(data, b.name || "Dialogue"), 0);
    t.clips.push(clip);
    S.tracks = S.tracks.every((x) => !x.clips.length) ? [t] : [...S.tracks, t];
    S.trackId = t.id; S.clipId = null; S.name = b.name || S.name;
    S.cues = (b.cues || []).map((c) => ({ id: c.id || uid("q"), character: c.character || "Alex", text: c.text || "", start: +c.start || 0, end: +c.end || 0 }));
  });
  toast(`Loaded audio and ${S.cues.length} lines from Lip Sync Studio.`, "success");
}
async function openProject(file) { await loadProject(file); fit(); changed(); toast(`Opened ${file.name}.`, "success"); }

// ---- Panels ----------------------------------------------------------------------
function showSheet(name) {
  const app = $("app");
  if (name) { app.dataset.sheet = name; app.classList.add("sheet-open"); } else app.classList.remove("sheet-open");
  document.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(app.classList.contains("sheet-open") && b.dataset.tab === app.dataset.sheet)));
  document.querySelectorAll("[data-pane]").forEach((p) => { p.hidden = p.dataset.pane !== app.dataset.sheet; });
  $("sheetTitle").textContent = { clip: "Clip and track", clean: "Clean up", voice: "Voice effects", subs: "Subtitles", file: "Export and share", tools: "Track tools", about: "About" }[app.dataset.sheet] || "";
  renderPanels();
}
function renderTransport() {
  $("btnPlay").innerHTML = S.playing && !rec ? ICONS.pause : ICONS.play;
  $("btnRec").classList.toggle("recording", !!rec);
  $("btnPlay").disabled = !!rec;
  $("btnLoop").setAttribute("aria-pressed", String(S.loop));
}
function renderHeads() {
  $("heads").innerHTML = `<div class="head-spacer"><button class="btn btn-icon" data-act="addTrack" title="Add track" aria-label="Add track">${ICONS.plus}</button></div>` +
    S.tracks.map((t) => `<div class="head${t.id === S.trackId ? " active" : ""}" data-track="${t.id}" style="height:${S.rowH}px">
      <button class="head-name">${escapeHtml(t.name)}</button>
      <div class="row"><button class="ms" data-ms="mute" aria-pressed="${t.mute}" aria-label="Mute">M</button><button class="ms" data-ms="solo" aria-pressed="${t.solo}" aria-label="Solo">S</button></div></div>`).join("") + `<div style="height:200px"></div>`;
  $("heads").scrollTop = S.scrollY;
}
function renderPanels() {
  const f = findClip(), t = curTrack(), set = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; };
  $("selInfo").textContent = S.range ? `Range ${fmt(S.range.a)} to ${fmt(S.range.b)} on ${t.name}` : f ? `Clip “${f.clip.name}”` : "Nothing selected";
  $("clipProps").hidden = !f;
  if (f) { set("clipStart", f.clip.start.toFixed(3)); set("clipLen", f.clip.len.toFixed(3)); set("clipGain", f.clip.gain); set("fadeIn", f.clip.fadeIn.toFixed(2)); set("fadeOut", f.clip.fadeOut.toFixed(2)); }
  set("trackName", t.name); set("trackGain", t.gain); set("trackPan", t.pan);
  $("trackGainV").textContent = `${t.gain > 0 ? "+" : ""}${t.gain} dB`; $("trackPanV").textContent = t.pan === 0 ? "Centre" : `${Math.round(Math.abs(t.pan) * 100)}% ${t.pan < 0 ? "left" : "right"}`;
  $("noiseState").textContent = S.noise ? "Using your noise sample." : "No noise sample yet: the quietest parts will be used.";
  if (document.activeElement !== $("duckBy")) {
    const keep = $("duckBy").value;
    $("duckBy").innerHTML = `<option value="all">All other tracks</option>` + S.tracks.filter((x) => x.id !== t.id).map((x) => `<option value="${x.id}">${escapeHtml(x.name)}</option>`).join("");
    if ([...$("duckBy").options].some((o) => o.value === keep)) $("duckBy").value = keep;
  }
  $("duckTarget").textContent = `Turns down “${t.name}” (the current track).`;
  $("loopList").innerHTML = S.loops.map((l) => `<div class="row loop-row" data-loop="${l.id}"><button class="btn loop-play" data-loop-act="play">${ICONS.play}<span>${escapeHtml(l.name)}</span><small>${fmt(l.a)} to ${fmt(l.b)}</small></button><button class="btn btn-icon btn-danger" data-loop-act="del" aria-label="Delete loop">${ICONS["trash-2"]}</button></div>`).join("");
  if (!$("cueList").contains(document.activeElement)) {
    $("cueList").innerHTML = S.cues.map((c) => `<div class="card cue${c.id === S.cueId ? " active" : ""}" data-cue="${c.id}">
      <div class="row"><input class="input cue-who" data-f="character" value="${escapeHtml(c.character)}" aria-label="Character"><button class="btn btn-icon" data-cue-act="play" aria-label="Play line">${ICONS.play}</button><button class="btn btn-icon btn-danger" data-cue-act="del" aria-label="Delete line">${ICONS["trash-2"]}</button></div>
      <textarea class="textarea" data-f="text" rows="2" aria-label="Text">${escapeHtml(c.text)}</textarea>
      <div class="grid2"><input class="input" type="number" step="0.05" min="0" data-f="start" value="${c.start.toFixed(2)}" aria-label="Start"><input class="input" type="number" step="0.05" min="0" data-f="end" value="${c.end.toFixed(2)}" aria-label="End"></div></div>`).join("") || `<p class="note">No lines yet.</p>`;
  }
}
/** Refreshes the screen; `dirty` schedules an autosave. */
let saveTimer = 0;
function changed(dirty = true) {
  redraw(); renderHeads(); renderPanels();
  $("btnUndo").disabled = !S.history.length; $("btnRedo").disabled = !S.future.length;
  if (document.activeElement !== $("projName")) $("projName").value = S.name;
  $("hint").hidden = S.tracks.some((t) => t.clips.length);
  if (dirty) { if (S.playing && !rec) { const at = S.playhead; stop(); play(at); } S.dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(autosave, 1500); }
}
async function autosave() {
  try {
    const steps = [30, 8, 0].find((n) => projectBytes(n) <= 150e6); // keep as much undo as fits
    if (steps === undefined) return void toast("Project is too large to autosave. Use Save project.", "error");
    await idb("readwrite", (s) => s.put(serializeProject(steps), "autosave"));
    S.dirty = false;
  } catch (_) { /* storage unavailable: Save project still works */ }
}
let menuOpened = 0;
function openMenu(cx, cy, at) {
  const m = $("menu");
  S.menuAt = at;
  m.classList.add("open");
  const r = m.getBoundingClientRect();
  m.style.left = `${clamp(cx - r.width / 2, 8, innerWidth - r.width - 8)}px`;
  const above = cy - r.height - 28, below = cy + 28;
  m.style.top = `${above >= 8 ? above : below + r.height <= innerHeight - 8 ? below : 8}px`;
  if (above < 8 && below + r.height > innerHeight - 8) m.style.left = `${cx < innerWidth / 2 ? innerWidth - r.width - 8 : 8}px`;
  menuOpened = performance.now();
}
function fit() { const end = Math.max(4, projectEnd()); S.scrollX = 0; zoomTo((cssW - 24) / end, 0); }

function wire() {
  wireTimeline();
  mountSpeech($("speechPanel"), {
    notify: toast,
    getAudio: () => {
      const end = projectEnd();
      if (!need(end > 0, "Add some audio first.")) return null;
      const [L] = mixdown(S.tracks, SOURCES, S.sr, 0, end);
      return resampleLinear(L.map((v) => v * Math.SQRT2), S.sr / 16000);
    },
    onResult: (lines) => edit(() => { S.cues = lines.map((l) => ({ id: uid("q"), character: "Alex", text: l.text, start: l.start, end: l.end })); })
  });
  const click = (id, fn) => $(id).addEventListener("click", fn);
  click("btnPlay", () => (S.playing ? stop() : play()));
  click("btnStop", () => { if (rec) return rec.mr.stop(); stop(); seek(S.range ? S.range.a : 0); S.scrollX = 0; });
  click("btnRec", toggleRecord);
  wireLoopHandle();
  click("btnLoop", () => { S.loop = !S.loop; renderTransport(); if (S.playing && !rec) play(S.playhead); });
  click("btnZoomIn", () => zoomTo(S.pps * 1.5)); click("btnZoomOut", () => zoomTo(S.pps / 1.5)); click("btnFit", fit);
  $("zoom").addEventListener("input", (e) => zoomTo(2 * Math.pow(2000, +e.target.value)));
  click("btnUndo", () => stepHistory(S.history, S.future)); click("btnRedo", () => stepHistory(S.future, S.history));
  click("btnImport", async () => importFiles(await pickFiles("audio/*,video/*,.wav,.mp3,.m4a,.aac,.ogg,.opus,.flac,.aif,.aiff,.amr,.wma,.caf,.ac3,.mka,.mkv,.lsaudio,.json,.srt,.vtt,.ass,.lrc,.sbv,.sub,.ttml,.txt", true)));
  const save = () => busy("Saving project…", async () => download(serializeProject(), `${safeName()}.lsaudio`));
  click("btnSave", save); click("btnSave2", save);
  click("btnOpen", async () => importFiles(await pickFiles(".lsaudio,.json", false)));
  click("btnNew", async () => {
    if (!(await askUser("Start a new empty project? Save first if you want to keep this one.", "Start new"))) return;
    stop(); SOURCES.clear(); const t = newTrack("Voice 1");
    Object.assign(S, { name: "Untitled mix", tracks: [t], trackId: t.id, cues: [], loops: [], history: [], future: [], clipboard: null, clipId: null, range: null, playhead: 0, scrollX: 0 });
    changed();
  });
  click("btnExport", exportAudio); click("btnSend", sendToMain);
  click("btnSubImport", async () => { const [f] = await pickFiles(".srt,.vtt,.ass,.ssa,.lrc,.sbv,.sub,.ttml,.xml,.txt,.json", false); if (f) busy("Reading subtitles…", async () => importSubs(await f.text(), f.name)); });
  click("btnSubExport", () => exportSubs($("subFormat").value));
  click("sheetClose", () => showSheet(null));
  wireVoiceLab();
  click("btnSpectro", () => { S.spectro = !S.spectro; $("btnSpectro").setAttribute("aria-pressed", String(S.spectro)); redraw(); });
  click("btnMergeDown", () => { const i = S.tracks.indexOf(curTrack()); if (need(i < S.tracks.length - 1, "There is no track below this one.")) mergeTracks([S.tracks[i], S.tracks[i + 1]], curTrack().name); });
  click("btnMergeAll", () => mergeTracks(audibleTracks(S.tracks), "Merged"));
  click("btnZip", exportTrackZip);
  click("btnDuck", duckTrack);
  click("btnMidSide", splitCentreSides);
  click("btnBatch", runBatch);
  click("btnLoopSave", saveLoop);
  click("btnNoiseSave", saveNoiseProfile); click("btnNoiseUse", useNoiseProfile); click("btnNoiseDel", deleteNoiseProfile);
  renderNoiseProfiles();
  // The finger that opened the menu must not press an item when it lifts.
  $("menu").addEventListener("click", (e) => { if (performance.now() - menuOpened < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!e.target.closest("#menu")) { if (!e.target.closest("#timeline")) $("menu").classList.remove("open"); }
    if (!b) return;
    if (b.dataset.tab) return showSheet($("app").classList.contains("sheet-open") && $("app").dataset.sheet === b.dataset.tab ? null : b.dataset.tab);
    if (b.dataset.act) { $("menu").classList.remove("open"); return ACTIONS[b.dataset.act](b.closest("#menu") && b.dataset.act === "paste" ? S.menuAt : undefined); }
    if (b.dataset.fx) return applyFx(b.dataset.fx, b.textContent.trim());
    const head = b.closest("[data-track]");
    if (head) {
      const t = S.tracks.find((x) => x.id === head.dataset.track);
      S.trackId = t.id;
      if (b.dataset.ms) { edit(() => { t[b.dataset.ms] = !t[b.dataset.ms]; }); return; }
      S.clipId = null; showSheet("clip"); return changed(false);
    }
    const loop = b.closest("[data-loop]");
    if (loop) {
      const l = S.loops.find((x) => x.id === loop.dataset.loop);
      if (b.dataset.loopAct === "del") return edit(() => { S.loops = S.loops.filter((x) => x.id !== l.id); });
      return loopOn({ a: l.a, b: l.b });
    }
    const card = b.closest("[data-cue]");
    if (card) {
      const c = S.cues.find((x) => x.id === card.dataset.cue);
      S.cueId = c.id;
      if (b.dataset.cueAct === "del") { b.blur(); return edit(() => { S.cues = S.cues.filter((x) => x !== c); }); }
      S.range = { a: c.start, b: c.end }; play(c.start); redraw();
    }
  });
  $("cueList").addEventListener("change", (e) => {
    const card = e.target.closest("[data-cue]"), f = e.target.dataset.f;
    if (!card || !f) return;
    const c = S.cues.find((x) => x.id === card.dataset.cue);
    edit(() => {
      if (f === "start" || f === "end") { c[f] = Math.max(0, +e.target.value || 0); if (c.end < c.start + 0.05) c.end = c.start + 0.05; }
      else c[f] = e.target.value.trim();
    });
  });
  $("cueList").addEventListener("focusin", (e) => { const card = e.target.closest("[data-cue]"); if (card) { S.cueId = card.dataset.cue; redraw(); } });
  const bind = (id, fn) => $(id).addEventListener("change", (e) => edit(() => fn(e.target.value)));
  const onClip = (fn) => (v) => { const f = findClip(); if (f) fn(f.clip, +v || 0); };
  bind("clipStart", onClip((c, v) => { c.start = Math.max(0, v); }));
  bind("clipLen", onClip((c, v) => { c.len = clamp(v, MIN_LEN, sourceLen(c.src) - c.off); }));
  bind("clipGain", onClip((c, v) => { c.gain = clamp(v, -40, 24); }));
  bind("fadeIn", onClip((c, v) => { c.fadeIn = clamp(v, 0, c.len); }));
  bind("fadeOut", onClip((c, v) => { c.fadeOut = clamp(v, 0, c.len); }));
  bind("trackName", (v) => { curTrack().name = v.trim() || "Track"; });
  let beforeMix = null;
  for (const [id, key] of [["trackGain", "gain"], ["trackPan", "pan"]]) {
    $(id).addEventListener("input", (e) => { beforeMix ||= snapshot(); curTrack()[key] = +e.target.value; if (!looping) liveMix(); redraw(); renderPanels(); });
    $(id).addEventListener("change", () => { if (beforeMix) { const b = beforeMix; beforeMix = null; S.history.push(b); S.future.length = 0; changed(false); if (looping) play(S.playhead); clearTimeout(saveTimer); saveTimer = setTimeout(autosave, 1500); $("btnUndo").disabled = false; } });
  }
  $("projName").addEventListener("change", (e) => edit(() => { S.name = e.target.value.trim() || "Untitled mix"; }));
  $("heads").addEventListener("wheel", (e) => { e.preventDefault(); scrollBy(0, e.deltaY); }, { passive: false });
  $("heads").addEventListener("scroll", () => { if (Math.abs($("heads").scrollTop - S.scrollY) > 1) { S.scrollY = $("heads").scrollTop; redraw(); } });
  $("expFormat").addEventListener("change", (e) => { $("kbpsField").hidden = e.target.value !== "mp3"; });
  document.addEventListener("dragover", (e) => e.preventDefault());
  document.addEventListener("drop", (e) => { e.preventDefault(); importFiles([...e.dataTransfer.files]); });
  document.addEventListener("keydown", (e) => {
    if ($("busy").classList.contains("open") || $("ask").classList.contains("open")) return;
    if ($("lab").classList.contains("open")) { if (e.key === "Escape") closeLab(); return; }
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    const run = mod ? { z: () => stepHistory(S.history, S.future), y: () => stepHistory(S.future, S.history), c: ACTIONS.copy, x: ACTIONS.cut, v: () => ACTIONS.paste(), d: ACTIONS.duplicate, s: save }[k]
      : { " ": () => (rec ? rec.mr.stop() : S.playing ? stop() : play()), s: ACTIONS.split, delete: ACTIONS.delete, backspace: ACTIONS.delete, r: toggleRecord, home: () => seek(0), "+": () => zoomTo(S.pps * 1.5), "=": () => zoomTo(S.pps * 1.5), "-": () => zoomTo(S.pps / 1.5), escape: () => { S.range = null; S.clipId = null; showSheet(null); changed(false); } }[k];
    if (run) { e.preventDefault(); if (!e.repeat || k === "+" || k === "-") run(); }
  });
  window.addEventListener("beforeunload", (e) => { if (S.dirty) e.preventDefault(); });
}
// ---- Loop handle -------------------------------------------------------------
// Mouse: drag the loop button onto a clip, subtitle line or selected range.
// Touch: double-tap the button; after a short delay a copy pops out to be dragged.
function loopTargetAt(cx, cy) {
  const r = cv.getBoundingClientRect(), x = cx - r.left, y = cy - r.top;
  if (x < 0 || y < 0 || x > r.width || y > r.height) return null;
  const t = tOf(x), inRange = S.range && t >= S.range.a && t <= S.range.b;
  if (y < RULER) return inRange ? { ...S.range } : null;
  if (y < HEAD) { const c = S.cues.find((q) => t >= q.start && t < q.end); return c ? { a: c.start, b: c.end, cue: c.id } : null; }
  const track = S.tracks[Math.floor((y - HEAD + S.scrollY) / S.rowH)];
  if (!track) return null;
  if (inRange && track.id === S.trackId) return { ...S.range };
  const clip = [...track.clips].reverse().find((c) => t >= c.start && t < clipEnd(c));
  return clip ? { a: clip.start, b: clipEnd(clip), track: track.id, clip: clip.id } : null;
}
function loopOn(target) {
  if (target.track) S.trackId = target.track;
  if (target.clip) S.clipId = target.clip;
  if (target.cue) S.cueId = target.cue;
  S.range = { a: target.a, b: target.b };
  S.loop = true;
  play(target.a);
  renderTransport(); changed(false);
}
function wireLoopHandle() {
  const btn = $("btnLoop"), pop = $("loopPop"), ghost = $("loopGhost");
  let drag = null, lastTap = 0, revealTimer = 0, hideTimer = 0, swallowClick = false;
  try { $("loopDelay").value = localStorage.getItem("lsas_loop_delay") ?? 200; } catch (_) {}
  $("loopDelay").addEventListener("change", (e) => { try { localStorage.setItem("lsas_loop_delay", e.target.value); } catch (_) {} });
  const hidePop = () => { clearTimeout(revealTimer); clearTimeout(hideTimer); pop.hidden = true; };
  const end = () => { drag = null; ghost.hidden = true; S.dropHint = null; redraw(); };
  const reveal = () => {
    const r = btn.getBoundingClientRect();
    pop.hidden = false;
    pop.style.left = `${clamp(r.left + r.width / 2 - 32, 8, innerWidth - 72)}px`;
    pop.style.top = `${r.bottom + 12}px`;
    hideTimer = setTimeout(hidePop, 6000);
    navigator.vibrate?.(15);
  };
  const start = (e) => {
    if (e.button > 0 || drag) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: e.currentTarget, mouse: e.pointerType === "mouse", moved: false };
    if (e.currentTarget === pop) clearTimeout(hideTimer);
  };
  const move = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    // A finger on the button itself does not drag: only the popped-out handle does.
    if (!drag.mouse && drag.from === btn) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
    drag.moved = true;
    ghost.hidden = false;
    ghost.style.left = `${e.clientX - 22}px`; ghost.style.top = `${e.clientY - (drag.mouse ? 22 : 56)}px`;
    S.dropHint = loopTargetAt(e.clientX, e.clientY - (drag.mouse ? 0 : 34)); redraw();
  };
  const up = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag, target = S.dropHint;
    end();
    if (e.type === "pointercancel") return hidePop();
    if (d.moved) {
      swallowClick = true; setTimeout(() => { swallowClick = false; }, 50);
      hidePop();
      return target ? loopOn(target) : toast("Drop the loop handle on a clip, a subtitle line or a selected range.");
    }
    if (d.from === pop) return hidePop();
    if (d.mouse) return;
    const now = performance.now();
    if (now - lastTap < 350) { lastTap = 0; clearTimeout(revealTimer); revealTimer = setTimeout(reveal, clamp(+$("loopDelay").value || 0, 0, 1500)); }
    else lastTap = now;
  };
  for (const el of [btn, pop]) {
    el.addEventListener("pointerdown", start);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  }
  btn.addEventListener("click", (e) => { if (swallowClick) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  // A second finger anywhere cancels the drag, so pinch and scroll keep working.
  document.addEventListener("pointerdown", (e) => { if (drag && e.pointerId !== drag.id) { end(); hidePop(); } else if (!drag && !pop.hidden && !e.target.closest("#loopPop, #btnLoop")) hidePop(); }, true);
}

/* About tab, Author card, Licences (acronym links) & online-only Ads */
function initAboutAndAds() {
  const AUTHOR_FALLBACK_ICON = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4IiB3aWR0aD0iMTI4IiBoZWlnaHQ9IjEyOCI+CiAgPGNpcmNsZSBjeD0iNjQiIGN5PSI0NiIgcj0iMjQiIGZpbGw9IiNkOGRlZWEiIGZpbGwtb3BhY2l0eT0iMC45MiIvPgogIDxwYXRoIGQ9Ik0yMiAxMDhjMi0yMiAyMC0zNiA0Mi0zNnM0MCAxNCA0MiAzNiIgZmlsbD0iI2Q4ZGVlYSIgZmlsbC1vcGFjaXR5PSIwLjkyIi8+Cjwvc3ZnPg==";
  const AUTHOR_FALLBACK_BIO = "A local-first multitrack audio editor for recording, cleaning up dialogue, applying effects, and handing audio to Lip Sync Studio.";
  const APP_LICENSE_CANDIDATES = ["BSD", "ISC", "LGPL", "MIT", "OFL"];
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
  wire();
  initAboutAndAds();
  try { const saved = await idb("readonly", (s) => s.get("autosave")); if (saved) { await loadProject(saved, true); toast("Restored your last session."); } } catch (_) {}
  showSheet("clip"); if (matchMedia("(max-width: 899px)").matches) showSheet(null);
  renderTransport(); changed(false); requestAnimationFrame(() => { fit(); frame(); });
}
boot();
