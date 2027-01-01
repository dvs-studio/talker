  // @BM-01: STATE, CONSTANTS, MASTER VISEME MODEL & HISTORY
  const APP_VERSION = "3.5";
  const MASTER_VISEMES = Object.freeze([
    { id: 0, code: "rest", moho: "rest", rhubarb: "X", color: "#4a5364", pattern: "dots",    open: 0.00, round: 0.15, wide: 0.35, phones: "Silence, pauses" },
    { id: 1, code: "AI",   moho: "AI",   rhubarb: "D", color: "#e87846", pattern: "diag",    open: 1.00, round: 0.20, wide: 0.72, phones: "AA AE AH, first half of AY and AW" },
    { id: 2, code: "E",    moho: "E",    rhubarb: "C", color: "#eab33e", pattern: "horiz",   open: 0.45, round: 0.05, wide: 1.00, phones: "EH ER EY IH IY" },
    { id: 3, code: "O",    moho: "O",    rhubarb: "E", color: "#d65d7a", pattern: "circle",  open: 0.80, round: 0.90, wide: 0.40, phones: "AO OW OY" },
    { id: 4, code: "U",    moho: "U",    rhubarb: "F", color: "#8e6ee2", pattern: "ring",    open: 0.42, round: 1.00, wide: 0.22, phones: "UH UW" },
    { id: 5, code: "WQ",   moho: "WQ",   rhubarb: "F", color: "#648de5", pattern: "cross",   open: 0.22, round: 1.00, wide: 0.12, phones: "W, Q" },
    { id: 6, code: "FV",   moho: "FV",   rhubarb: "G", color: "#42b59b", pattern: "chevron", open: 0.20, round: 0.10, wide: 0.68, phones: "F V" },
    { id: 7, code: "L",    moho: "L",    rhubarb: "H", color: "#63b868", pattern: "vert",    open: 0.56, round: 0.18, wide: 0.62, phones: "L D N T TH DH" },
    { id: 8, code: "MBP",  moho: "MBP",  rhubarb: "A", color: "#c97a96", pattern: "bar",     open: 0.02, round: 0.25, wide: 0.52, phones: "M B P" },
    { id: 9, code: "etc",  moho: "etc",  rhubarb: "B", color: "#7f99b2", pattern: "grid",    open: 0.30, round: 0.20, wide: 0.62, phones: "K G S Z SH ZH CH JH R NG Y" }
  ]);
  const VISEME_BY_CODE = new Map(MASTER_VISEMES.map((v) => [v.code.toLowerCase(), v]));
  const VISEME_BY_ID = new Map(MASTER_VISEMES.map((v) => [v.id, v]));
  const RHUBARB_TO_VISEME = Object.freeze({ X: 0, A: 8, B: 9, C: 2, D: 1, E: 3, F: 4, G: 6, H: 7 });

  const $ = (id) => document.getElementById(id);
  const on = (id, type, fn) => $(id).addEventListener(type, fn);
  const escapeHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeFileName = (s) => String(s).replace(/[^a-zA-Z0-9._-]+/g, "_");

  const store = {
    get(key, fallback) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (_) { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; } },
    remove(key) { try { localStorage.removeItem(key); return true; } catch (_) { return false; } }
  };
  const CUSTOM_WORDS_KEY = "lip_sync_custom_words_v1";
  const OS_VOICES_KEY = "lip_sync_os_voices_v1";
  const UI_KEY = "lip_sync_ui_v3";
  const PROJECT_KEY = "lip_sync_project_v3";

  const STATE = {
    version: APP_VERSION,
    projectName: "Morning Broadcast",
    audioName: "demo_broadcast.wav",
    fps: 24, duration: 8.0, playhead: 0, playing: false, loop: true, snap: true,
    showGuides: false, showNames: true, renderMode: "auto", backdrop: "studio",
    aiBlendOnExport: false, // Export-only. Never applied to the timeline, load, save or re-align.
    blendWindowFrames: 2, includeIntensityExport: true, dedupExport: true,
    activeCharacterId: "char_alex",
    selectedSegment: null, // { charId, index }
    timelineTool: "select",
    selectionRange: null, // { kind, charId, id, start, end, label }
    playSelectionLoop: false, playingSelectionOnly: false,
    timelineZoom: 140, timelineVZoom: 1.0, timelineScrollX: 0, timelineScrollY: 0,
    characters: [],
    sentences: [], // [{ id, charId, start, end, text (may hold <tags>), timing?, phrases }]
    waveformPeaks: new Float32Array(0),
    sampleAssets: { mouths: {}, heads: {}, blinks: {} },
    sessionAudio: null, // { name, sampleRate, bytes }
    voiceMod: { preset: "natural", speed: 1.0, pitchSt: 0, formant: 1.0, modDepth: 0, drive: 0 },
    blinkConfig: { type1Cadence: 3.2, type1HoldFrames: 3, type1Case: "blink", type2Cadence: 3.4, type2HoldFrames: 3, type2StaggerMs: 25 },
    manualBlinks: [], // [{ id, charId, time, kind, holdFrames }]
    timeDisplayUnit: "s",
    customWordLexicon: store.get(CUSTOM_WORDS_KEY, {}), // word -> number[] | { v: number[], say: string }
    unrecognizedWords: [],
    pendingBake: null,
    dubAudioBuffer: null, dubAudioName: "",
    subtitleDetectedFormat: "none",
    ttsEngine: "os", // "os" (device voices) | "builtin"
    osVoices: [], osVoicePrefs: store.get(OS_VOICES_KEY, {}), liveVoice: false,
    osIsolatedBusy: false,
    effectLayer: null, // { visible, buffer, peaks, regions }
    history: [], future: []
  };
  const saveOsVoicePrefs = () => store.set(OS_VOICES_KEY, STATE.osVoicePrefs);

  /** Editing is locked during OS capture, or during a preview unless the effects layer is hidden. */
  function isEditingLocked() {
    if (STATE.osIsolatedBusy) return true;
    if (STATE.pendingBake) return !(STATE.effectLayer && !STATE.effectLayer.visible);
    return false;
  }
  function blockedByLock() {
    if (!isEditingLocked()) return false;
    makeToast(STATE.osIsolatedBusy ? "Wait for the voice capture to finish, or press Stop." : "Apply or discard the preview first.");
    return true;
  }

  const MAX_HISTORY = 40;
  let _idSeq = 1;
  const uid = (prefix = "id") => `${prefix}_${Date.now().toString(36)}_${(_idSeq++).toString(36)}`;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const quantizeIntensity = (v) => clamp(Math.round(v * 5) / 5, 0.2, 2.0);
  const formatUnit = (sec) => STATE.timeDisplayUnit === "f" ? `f${Math.round(Math.max(0, sec) * STATE.fps)}` : `${Math.max(0, sec).toFixed(2)}s`;
  const formatTime = (sec) => {
    const s = Math.round(Math.max(0, sec) * 100) / 100, m = Math.floor(s / 60);
    const clock = `${String(m).padStart(2, "0")}:${(s - m * 60).toFixed(2).padStart(5, "0")}`;
    const frame = `F${String(Math.floor(s * STATE.fps)).padStart(3, "0")}`;
    return STATE.timeDisplayUnit === "f" ? `${frame} · ${clock}` : `${clock} · ${frame}`;
  };

  function makeToast(message, kind = "info", actions = null) {
    const stack = $("toastStack");
    const el = document.createElement("div");
    el.className = `toast ${kind}`;
    const hasActions = Array.isArray(actions) && actions.length > 0;
    const timer = setTimeout(() => el.remove(), hasActions ? 12000 : kind === "error" ? 6500 : 3800);
    if (hasActions) {
      const msg = document.createElement("span");
      msg.className = "toast-msg";
      msg.textContent = message;
      const bar = document.createElement("div");
      bar.className = "toast-actions";
      for (const act of actions) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `btn ${act.cls || ""}`.trim();
        b.textContent = act.label;
        b.addEventListener("click", () => { clearTimeout(timer); el.remove(); act.onClick?.(); });
        bar.appendChild(b);
      }
      el.append(msg, bar);
    } else {
      el.textContent = message;
    }
    stack.appendChild(el);
    while (stack.children.length > 3) stack.firstElementChild.remove();
  }

  function newCharacter(name, idx = 0) {
    const skins = ["#e8be9e", "#c58d68", "#f0ccb0", "#a67052"];
    const hairs = ["#2f241f", "#1f191a", "#6b4a2b", "#3a2520"];
    const shirts = ["#34526b", "#7f3f39", "#3e5c4a", "#6b4f2f", "#4a436e", "#2f5f66"];
    return {
      id: uid("char"), name, assetKey: idx % 2 ? "maya" : "alex",
      skin: skins[idx % skins.length], hair: hairs[idx % hairs.length], shirt: shirts[idx % shirts.length],
      mouthScale: 1.0, mouthX: 0, mouthY: 52, blinkInterval: 3.4 + (idx % 3) * 0.4,
      voice: { preset: idx % 2 ? "eve" : "adam", rate: 1, pitch: 0, formant: 1 },
      customAssets: null, visemes: []
    };
  }
  /** Colours from opened files go into markup, so only real hex colours are accepted. */
  const safeColor = (v, fallback) => (/^#[0-9a-f]{3,8}$/i.test(String(v)) ? String(v) : fallback);
  function ensureCharacterShape(c, idx) {
    c.skin = safeColor(c.skin, "#e8be9e");
    c.hair = safeColor(c.hair, "#2f241f");
    c.shirt = safeColor(c.shirt, "#34526b");
    if (!c.voice) c.voice = { preset: c.assetKey === "maya" ? "eve" : "adam", rate: 1, pitch: 0, formant: 1 };
    if (!c.assetKey) c.assetKey = idx % 2 ? "maya" : "alex";
    if (!c.blinkInterval) c.blinkInterval = c.blinkSec || 3.4;
    delete c.blinkSec; delete c.isBlinking; delete c.nextBlinkAt; delete c.blinkUntil;
    if (!("customAssets" in c)) c.customAssets = null;
    return c;
  }

  /** Every character's viseme list strictly tiles [0, duration] with no gaps or overlaps. */
  function normalizeCharacterVisemes(char) {
    const dur = Math.max(0.5, STATE.duration);
    const list = Array.isArray(char.visemes) ? char.visemes.slice().sort((a, b) => a.start - b.start) : [];
    const out = [];
    let cursor = 0;
    for (let i = 0; i < list.length && cursor < dur; i++) {
      const seg = list[i];
      const end = i === list.length - 1 ? dur : clamp(seg.end, cursor + 0.01, dur);
      if (end - cursor < 0.012 && out.length) { out[out.length - 1].end = end; cursor = end; continue; }
      out.push({
        id: seg.id || uid("v"), start: Number(cursor.toFixed(4)), end: Number(end.toFixed(4)),
        visemeId: Number.isFinite(seg.visemeId) ? clamp(Math.round(seg.visemeId), 0, 9) : 0,
        intensity: quantizeIntensity(Number.isFinite(seg.intensity) ? seg.intensity : 1), word: seg.word || ""
      });
      cursor = Number(end.toFixed(4));
    }
    if (!out.length) out.push({ id: uid("v"), start: 0, end: dur, visemeId: 0, intensity: 1, word: "" });
    out[0].start = 0;
    out[out.length - 1].end = Number(dur.toFixed(4));
    char.visemes = out;
  }

  function snapshotProject() {
    return JSON.stringify({
      projectName: STATE.projectName, audioName: STATE.audioName, fps: STATE.fps, duration: STATE.duration,
      characters: STATE.characters.map(({ customAssets, isBlinking, nextBlinkAt, blinkUntil, ...c }) => c),
      sentences: STATE.sentences, manualBlinks: STATE.manualBlinks, blinkConfig: STATE.blinkConfig
    });
  }
  /** A history entry keeps the audio by reference, so undo restores sound and timing together. */
  const takeEntry = () => ({ json: snapshotProject(), buffer: AUDIO_ENGINE.buffer, peaks: STATE.waveformPeaks, session: STATE.sessionAudio });

  function pushHistory(entry = takeEntry()) {
    const last = STATE.history[STATE.history.length - 1];
    if (last && last.json === entry.json && last.buffer === entry.buffer) return;
    STATE.history.push(entry);
    if (STATE.history.length > MAX_HISTORY) STATE.history.shift();
    STATE.future.length = 0;
    updateUndoButtons();
  }

  function restoreEntry(entry) {
    const data = JSON.parse(entry.json);
    const assets = new Map(STATE.characters.map((c) => [c.id, c.customAssets]));
    Object.assign(STATE, {
      projectName: data.projectName, audioName: data.audioName, fps: data.fps, duration: data.duration,
      sentences: data.sentences, manualBlinks: data.manualBlinks || [], blinkConfig: data.blinkConfig || STATE.blinkConfig
    });
    STATE.characters = data.characters.map((c) => ({ ...c, customAssets: assets.get(c.id) || null }));
    AUDIO_ENGINE.buffer = entry.buffer;
    STATE.waveformPeaks = entry.peaks;
    STATE.sessionAudio = entry.session;
    if (!STATE.characters.some((c) => c.id === STATE.activeCharacterId)) STATE.activeCharacterId = STATE.characters[0]?.id || "";
    STATE.selectedSegment = null;
    STATE.selectionRange = null;
    STATE.playhead = clamp(STATE.playhead, 0, STATE.duration);
    syncAllUI();
  }

  function undoRedo(from, to) {
    if (blockedByLock() || !from.length) return;
    AUDIO_ENGINE.pause();
    to.push(takeEntry());
    restoreEntry(from.pop());
    updateUndoButtons();
  }

  const getActiveCharacter = () => STATE.characters.find((c) => c.id === STATE.activeCharacterId) || STATE.characters[0] || null;

  function getVisemeAt(char, timeSec) {
    const list = char?.visemes;
    if (!list?.length) return { visemeId: 0, intensity: 1, index: 0 };
    const t = clamp(timeSec, 0, STATE.duration);
    let lo = 0, hi = list.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1, seg = list[mid];
      if (t < seg.start) hi = mid - 1;
      else if (t >= seg.end && mid < list.length - 1) lo = mid + 1;
      else return { ...seg, index: mid };
    }
    return { ...list[list.length - 1], index: list.length - 1 };
  }

  // @BM-02: WEB AUDIO ENGINE & WAVEFORM ANALYSIS
  const AUDIO_ENGINE = {
    ctx: null, buffer: null, source: null, gain: null, startedAtCtx: 0, startedOffset: 0,

    ensureContext() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        this.gain = this.ctx.createGain();
        this.gain.connect(this.ctx.destination);
        this.setMuted(STATE.liveVoice);
      }
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return this.ctx;
    },
    setMuted(muted) { if (this.gain) this.gain.gain.value = muted ? 0 : 0.9; },

    bufferFrom(samples, sampleRate) {
      const buf = new AudioBuffer({ numberOfChannels: 1, length: Math.max(1, samples.length), sampleRate });
      buf.getChannelData(0).set(samples);
      return buf;
    },
    silence(seconds, sampleRate = 22050) {
      return new AudioBuffer({ numberOfChannels: 1, length: Math.max(1, Math.ceil(seconds * sampleRate)), sampleRate });
    },
    mono(buffer) {
      if (buffer.numberOfChannels === 1) return buffer.getChannelData(0);
      const out = new Float32Array(buffer.length);
      for (let c = 0; c < buffer.numberOfChannels; c++) {
        const d = buffer.getChannelData(c);
        for (let i = 0; i < d.length; i++) out[i] += d[i] / buffer.numberOfChannels;
      }
      return out;
    },

    /** Makes `buffer` the timeline audio and refreshes duration and waveform. */
    use(buffer, name, isSession = true) {
      this.pause();
      this.buffer = buffer;
      STATE.audioName = name;
      STATE.duration = Math.max(1, Number(buffer.duration.toFixed(4)));
      STATE.waveformPeaks = computePeaks(buffer);
      STATE.sessionAudio = isSession ? { name, sampleRate: buffer.sampleRate, bytes: 44 + buffer.length * 2 } : null;
      STATE.playhead = clamp(STATE.playhead, 0, STATE.duration);
    },

    async decode(file) {
      return this.ensureContext().decodeAudioData(await file.arrayBuffer());
    },

    play(offsetSec = STATE.playhead, extraDestination = null) {
      this.stopSourceOnly();
      if (!this.buffer) return;
      const ctx = this.ensureContext();
      const src = ctx.createBufferSource();
      src.buffer = this.buffer;
      src.connect(this.gain);
      if (extraDestination) src.connect(extraDestination);
      const offset = clamp(offsetSec, 0, Math.max(0, STATE.duration - 0.01));
      this.startedAtCtx = ctx.currentTime;
      this.startedOffset = offset;
      this.source = src;
      src.start(0, Math.min(offset, this.buffer.duration));
      STATE.playing = true;
      onPlaybackStarted(offset);
      updateTransportButtons();
    },
    stopSourceOnly() {
      if (this.source) {
        try { this.source.stop(); this.source.disconnect(); } catch (_) {}
        this.source = null;
      }
    },
    pause() {
      if (STATE.playing) STATE.playhead = this.getCurrentTime();
      this.stopSourceOnly();
      STATE.playing = false;
      onPlaybackStopped();
      updateTransportButtons();
    },
    stop() {
      this.pause();
      STATE.playingSelectionOnly = false;
      STATE.playhead = 0;
      updateTimecode();
    },
    getCurrentTime() {
      if (!STATE.playing || !this.ctx) return STATE.playhead;
      const t = this.startedOffset + Math.max(0, this.ctx.currentTime - this.startedAtCtx);
      return Math.min(t, STATE.duration);
    }
  };

  function computePeaks(buffer) {
    const ch = buffer.getChannelData(0);
    const buckets = clamp(Math.ceil(buffer.duration * 160), 800, 6000);
    const peaks = new Float32Array(buckets);
    const block = ch.length / buckets;
    let max = 0.001;
    for (let b = 0; b < buckets; b++) {
      const end = Math.min(ch.length, Math.floor((b + 1) * block));
      const start = Math.floor(b * block);
      const step = Math.max(1, Math.floor((end - start) / 64));
      let peak = 0;
      for (let i = start; i < end; i += step) peak = Math.max(peak, Math.abs(ch[i]));
      peaks[b] = peak;
      max = Math.max(max, peak);
    }
    if (max > 0.01) for (let b = 0; b < buckets; b++) peaks[b] /= max;
    else peaks.fill(0);
    return peaks;
  }

  /** Returns [[start,end], ...] regions of sound, split at pauses of at least `gapSec`. */
  function detectSpeechRegions(samples, sr, gapSec = 0.24) {
    const hop = Math.max(1, Math.floor(sr * 0.02));
    const env = [];
    for (let i = 0; i < samples.length; i += hop) {
      let sum = 0;
      const end = Math.min(samples.length, i + hop);
      for (let j = i; j < end; j++) sum += samples[j] * samples[j];
      env.push(Math.sqrt(sum / (end - i)));
    }
    const sorted = env.slice().sort((a, b) => a - b);
    const floor = sorted[Math.floor(sorted.length * 0.1)] || 0;
    const top = sorted[Math.floor(sorted.length * 0.95)] || 0;
    if (top < 0.004) return [];
    const thresh = Math.max(floor * 2.5, top * 0.08, 0.003);
    const regions = [];
    let start = -1, last = -1;
    env.forEach((v, k) => {
      if (v < thresh) return;
      const t = (k * hop) / sr;
      if (start < 0) start = t;
      else if (t - last > gapSec) { regions.push([start, last]); start = t; }
      last = t + hop / sr;
    });
    if (start >= 0) regions.push([start, Math.min(last, samples.length / sr)]);
    return regions.filter(([a, b]) => b - a >= 0.06);
  }

  /** Time-stretch without changing pitch (WSOLA). factor = output length / input length. */
  function timeStretch(x, sr, factor) {
    if (Math.abs(factor - 1) < 0.01 || x.length < sr * 0.08) return x.slice();
    const win = Math.round(sr * 0.04), hop = win >> 1, seek = Math.round(sr * 0.012);
    const outLen = Math.round(x.length * factor);
    const out = new Float32Array(outLen + win), norm = new Float32Array(outLen + win);
    const w = new Float32Array(win);
    for (let i = 0; i < win; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / win);
    let prev = 0;
    for (let o = 0; o < outLen; o += hop) {
      const ideal = Math.round(o / factor);
      let best = clamp(ideal, 0, x.length - win);
      if (o > 0) {
        const natural = prev + hop;
        let bestScore = -Infinity;
        for (let c = Math.max(0, ideal - seek); c <= Math.min(x.length - win, ideal + seek); c += 2) {
          let score = 0;
          for (let i = 0; i < hop; i += 4) score += x[c + i] * (x[natural + i] || 0);
          if (score > bestScore) { bestScore = score; best = c; }
        }
      }
      for (let i = 0; i < win; i++) { out[o + i] += (x[best + i] || 0) * w[i]; norm[o + i] += w[i]; }
      prev = best;
    }
    const res = out.subarray(0, outLen);
    for (let i = 0; i < outLen; i++) if (norm[i] > 1e-3) res[i] /= norm[i];
    return res.slice();
  }
  function resampleLinear(x, ratio) {
    const out = new Float32Array(Math.max(1, Math.floor(x.length / ratio)));
    for (let i = 0; i < out.length; i++) {
      const p = i * ratio, k = Math.floor(p), f = p - k;
      out[i] = (x[k] || 0) * (1 - f) + (x[k + 1] || 0) * f;
    }
    return out;
  }

  function encodeWavBlob(buffer) {
    const data = AUDIO_ENGINE.mono(buffer), sr = buffer.sampleRate;
    const view = new DataView(new ArrayBuffer(44 + data.length * 2));
    const str = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
    str(0, "RIFF"); view.setUint32(4, 36 + data.length * 2, true); str(8, "WAVE"); str(12, "fmt ");
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, sr, true); view.setUint32(28, sr * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    str(36, "data"); view.setUint32(40, data.length * 2, true);
    for (let i = 0; i < data.length; i++) view.setInt16(44 + i * 2, clamp(data[i], -1, 1) * 32767, true);
    return new Blob([view], { type: "audio/wav" });
  }
