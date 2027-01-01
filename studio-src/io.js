// @AS-04: DECODING, CONVERTER, PROJECT FILE, BRIDGE FILE
let audioCtx = null;
const ctx = () => (audioCtx ||= new (window.AudioContext || window.webkitAudioContext)({ sampleRate: S.sr }));
const FFMPEG_BASE = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/";

async function decodeBytes(bytes) {
  const aiff = decodeAiff(bytes);
  if (aiff) {
    if (aiff.sr === S.sr) return aiff.data;
    return aiff.data.map((d) => resampleLinear(d, aiff.sr / S.sr));
  }
  const off = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 1, S.sr); // decodes straight to the project rate
  const buf = await off.decodeAudioData(bytes.slice().buffer);
  return Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i).slice());
}
/** Browser decoder first; the optional FFmpeg converter handles everything else. */
async function decodeFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  try { return await decodeBytes(bytes); }
  catch (_) {
    const ok = await askUser(`This browser cannot read ${file.name}. Download the FFmpeg converter (about 31 MB, needs internet) and try with it?`, "Download and convert");
    if (!ok) throw new Error("Format not supported by this browser");
    const wav = await convert(bytes, "in." + (file.name.split(".").pop() || "bin").replace(/\W/g, ""), "out.wav", ["-vn", "-ac", "2", "-ar", String(S.sr), "-c:a", "pcm_s16le"]);
    return decodeBytes(wav);
  }
}

// FFmpeg runs in a worker built from a string, so it also works when this page is opened from a file.
const WORKER_SRC = `let core, log = [];
onmessage = async ({ data: m }) => {
  try {
    if (m.type === "load") {
      importScripts(m.base + "ffmpeg-core.js");
      const wasmURL = m.base + "ffmpeg-core.wasm";
      core = await createFFmpegCore({ mainScriptUrlOrBlob: m.base + "ffmpeg-core.js#" + btoa(JSON.stringify({ wasmURL, workerURL: "" })) });
      core.setLogger((e) => { log.push(e.message); if (log.length > 40) log.shift(); });
      return postMessage({ id: m.id });
    }
    log = [];
    core.FS.writeFile(m.input, m.bytes);
    core.exec("-i", m.input, ...m.args, m.output);
    const code = core.ret; core.reset();
    core.FS.unlink(m.input);
    if (code !== 0) throw new Error(log.slice(-2).join(" ") || "Conversion failed");
    const out = core.FS.readFile(m.output); core.FS.unlink(m.output);
    postMessage({ id: m.id, out }, [out.buffer]);
  } catch (e) { postMessage({ id: m.id, error: String((e && e.message) || e) }); }
};`;
let ffmpeg = null;
function workerCall(w, msg) {
  return new Promise((resolve, reject) => {
    const id = uid("m");
    const done = (e) => { if (e.data.id !== id) return; w.removeEventListener("message", done); e.data.error ? reject(new Error(e.data.error)) : resolve(e.data.out); };
    w.addEventListener("message", done);
    w.onerror = (e) => reject(new Error(e.message || "The converter could not start"));
    w.postMessage({ ...msg, id });
  });
}
async function convert(bytes, input, output, args) {
  if (!ffmpeg) {
    toast("Loading the converter…");
    const w = new Worker(URL.createObjectURL(new Blob([WORKER_SRC], { type: "text/javascript" })));
    try { await workerCall(w, { type: "load", base: FFMPEG_BASE }); } catch (e) { w.terminate(); throw new Error("Could not load the converter. Check the internet connection. " + e.message); }
    ffmpeg = w;
  }
  return workerCall(ffmpeg, { type: "run", bytes, input, output, args });
}

/** Project file: "LSAS", header length, JSON header, then 16-bit PCM for each source channel.
 *  `undoSteps` > 0 (autosave only) also keeps that much undo history and the audio it needs. */
function serializeProject(undoSteps = 0) {
  const history = undoSteps ? S.history.slice(-undoSteps) : [], future = undoSteps ? S.future.slice(-undoSteps) : [];
  const used = new Set(S.tracks.flatMap((t) => t.clips.map((c) => c.src)));
  for (const step of [...history, ...future]) for (const m of step.matchAll(/"src":"([^"]+)"/g)) used.add(m[1]);
  const list = [...used].filter((id) => SOURCES.has(id)).map((id) => ({ id, name: SOURCES.get(id).name, ch: SOURCES.get(id).data.length, n: SOURCES.get(id).data[0].length }));
  const head = new TextEncoder().encode(JSON.stringify({ format: "lipsync-audio-studio", version: 1, sr: S.sr, name: S.name, tracks: S.tracks, cues: S.cues, loops: S.loops, history, future, sources: list }));
  const len = new Uint8Array(4); new DataView(len.buffer).setUint32(0, head.length, true);
  const parts = [new TextEncoder().encode("LSAS"), len, head];
  for (const s of list) for (const d of SOURCES.get(s.id).data) parts.push(Int16Array.from(d, (v) => toInt(v, 16)));
  return new Blob(parts, { type: "application/octet-stream" });
}
/** Bytes of 16-bit audio a saved copy with `undoSteps` of history would hold. */
function projectBytes(undoSteps) {
  const texts = [snapshot(), ...(undoSteps ? [...S.history.slice(-undoSteps), ...S.future.slice(-undoSteps)] : [])];
  const used = new Set();
  for (const t of texts) for (const m of t.matchAll(/"src":"([^"]+)"/g)) used.add(m[1]);
  return [...used].reduce((n, id) => { const s = SOURCES.get(id); return s ? n + s.data.length * s.data[0].length * 2 : n; }, 0);
}
/** A project file is input from outside: keep only the fields and value types the app expects. */
function cleanProject(head, sources) {
  const id = (v, p) => (typeof v === "string" && /^[\w-]{1,64}$/.test(v) ? v : uid(p));
  const n = (v, d = 0) => (Number.isFinite(+v) ? +v : d), text = (v, d = "") => (typeof v === "string" ? v : d);
  const tracks = (Array.isArray(head.tracks) ? head.tracks : []).map((t, i) => ({
    id: id(t.id, "t"), name: text(t.name, `Voice ${i + 1}`), gain: n(t.gain), pan: clamp(n(t.pan), -1, 1), mute: !!t.mute, solo: !!t.solo,
    clips: (Array.isArray(t.clips) ? t.clips : []).filter((c) => sources.has(c.src)).map((c) => ({ id: id(c.id, "c"), src: c.src, start: Math.max(0, n(c.start)), off: Math.max(0, n(c.off)), len: Math.max(MIN_LEN, n(c.len, MIN_LEN)), gain: n(c.gain), fadeIn: Math.max(0, n(c.fadeIn)), fadeOut: Math.max(0, n(c.fadeOut)), name: text(c.name, "Clip") }))
  }));
  if (!tracks.length) tracks.push(newTrack("Voice 1"));
  const cues = (Array.isArray(head.cues) ? head.cues : []).map((c) => ({ id: id(c.id, "q"), character: text(c.character, "Alex"), text: text(c.text), start: Math.max(0, n(c.start)), end: Math.max(0, n(c.end)) }));
  const loops = (Array.isArray(head.loops) ? head.loops : []).map((l) => ({ id: id(l.id, "l"), name: text(l.name, "Loop"), a: Math.max(0, n(l.a)), b: Math.max(0, n(l.b)) })).filter((l) => l.b > l.a);
  return { name: text(head.name, "Untitled mix"), tracks, cues, loops };
}
async function loadProject(blob, keepUndo = false) {
  const buf = await blob.arrayBuffer();
  if (new TextDecoder().decode(buf.slice(0, 4)) !== "LSAS") throw new Error("Not an Audio Studio project");
  const n = new DataView(buf).getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(buf.slice(8, 8 + n)));
  let o = 8 + n;
  const sources = new Map();
  for (const s of head.sources) {
    if (!/^[\w-]{1,64}$/.test(s.id)) throw new Error("This project file is damaged.");
    const data = [];
    for (let c = 0; c < s.ch; c++) { const i16 = new Int16Array(buf.slice(o, o + s.n * 2)); data.push(Float32Array.from(i16, (v) => v / 32767)); o += s.n * 2; }
    sources.set(s.id, { data, name: String(s.name) });
  }
  stop();
  if (head.sr !== S.sr) { S.sr = head.sr; audioCtx?.close(); audioCtx = null; }
  const project = cleanProject(head, sources);
  SOURCES.clear(); sources.forEach((v, k) => SOURCES.set(k, v));
  const steps = (list) => (keepUndo && Array.isArray(list) ? list.filter((x) => typeof x === "string") : []);
  Object.assign(S, project, { history: steps(head.history), future: steps(head.future), clipboard: null, clipId: null, cueId: null, range: null, playhead: 0, trackId: project.tracks[0].id });
}

// IndexedDB autosave, so a phone that drops the tab does not lose the session.
const idb = (mode, fn) => new Promise((resolve, reject) => {
  const open = indexedDB.open("lipsync_audio_studio", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("kv");
  open.onerror = () => reject(open.error);
  open.onsuccess = () => { const tx = open.result.transaction("kv", mode), req = fn(tx.objectStore("kv")); tx.oncomplete = () => { resolve(req.result); open.result.close(); }; tx.onerror = () => reject(tx.error); };
});

const toBase64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
const fromBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
