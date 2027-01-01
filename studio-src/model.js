// @AS-03: PROJECT MODEL, HISTORY AND EDIT OPERATIONS
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const $ = (id) => document.getElementById(id);
let _seq = 0;
const uid = (p) => `${p}_${Date.now().toString(36)}_${(_seq++).toString(36)}`;
const MIN_LEN = 0.01;

const newTrack = (name) => ({ id: uid("t"), name, gain: 0, pan: 0, mute: false, solo: false, clips: [] });
const S = {
  name: "Untitled mix", sr: 44100, tracks: [newTrack("Voice 1")], cues: [], loops: [], spectro: false,
  trackId: null, clipId: null, cueId: null, range: null, playhead: 0, playing: false, loop: false,
  pps: 80, rowH: 92, scrollX: 0, scrollY: 0, history: [], future: [], clipboard: null, noise: null, dirty: false
};
S.trackId = S.tracks[0].id;
const SOURCES = new Map(); // id -> { data: [Float32Array], name, peaks }. Never modified once added.

function addSource(data, name) { const id = uid("a"); SOURCES.set(id, { data, name }); return id; }
const sourceLen = (id) => SOURCES.get(id).data[0].length / S.sr;
const makeClip = (src, start, extra = {}) => ({ id: uid("c"), src, start, off: 0, len: sourceLen(src), gain: 0, fadeIn: 0, fadeOut: 0, name: SOURCES.get(src).name, ...extra });
const curTrack = () => S.tracks.find((t) => t.id === S.trackId) || S.tracks[0];
function findClip(id = S.clipId) { for (const t of S.tracks) { const c = t.clips.find((x) => x.id === id); if (c) return { track: t, clip: c }; } return null; }
const clipEnd = (c) => c.start + c.len;
const projectEnd = () => Math.max(0, ...S.tracks.flatMap((t) => t.clips.map(clipEnd)), ...S.cues.map((c) => c.end));

const snapshot = () => JSON.stringify({ name: S.name, tracks: S.tracks, cues: S.cues, loops: S.loops });
/** Call with a snapshot taken before the change. */
function commit(before) {
  if (before === snapshot()) return;
  S.history.push(before);
  if (S.history.length > 60) S.history.shift();
  S.future.length = 0;
  pruneSources();
  changed();
}
function edit(fn) { const before = snapshot(); const r = fn(); commit(before); return r; }
function stepHistory(from, to) {
  if (!from.length) return;
  to.push(snapshot());
  Object.assign(S, JSON.parse(from.pop()));
  if (!S.tracks.some((t) => t.id === S.trackId)) S.trackId = S.tracks[0]?.id;
  if (!findClip()) S.clipId = null;
  changed();
}
/** Frees audio that neither the project, the history nor the clipboard can reach. */
function pruneSources() {
  const used = new Set();
  const texts = [snapshot(), ...S.history, ...S.future, JSON.stringify(S.clipboard)];
  for (const t of texts) for (const m of t.matchAll(/"src":"([^"]+)"/g)) used.add(m[1]);
  for (const id of SOURCES.keys()) if (!used.has(id)) SOURCES.delete(id);
}

/** Splits one clip at project time t. Returns the right-hand part, or null. */
function splitClip(track, clip, t) {
  const k = t - clip.start;
  if (k < MIN_LEN || clip.len - k < MIN_LEN) return null;
  const right = { ...clip, id: uid("c"), start: t, off: clip.off + k, len: clip.len - k, fadeIn: 0 };
  clip.len = k; clip.fadeOut = 0;
  track.clips.splice(track.clips.indexOf(clip) + 1, 0, right);
  return right;
}
const splitTrackAt = (track, t) => [...track.clips].forEach((c) => splitClip(track, c, t));

function insertTime(at, dur, tracks = S.tracks) {
  for (const t of tracks) { splitTrackAt(t, at); t.clips.forEach((c) => { if (c.start >= at - 1e-6) c.start += dur; }); }
  if (tracks === S.tracks) for (const c of S.cues) { if (c.start >= at) { c.start += dur; c.end += dur; } else if (c.end > at) c.end += dur; }
}
/** Removes [a,b]. ripple = later material slides left. */
function removeRange(a, b, tracks, ripple) {
  for (const t of tracks) {
    splitTrackAt(t, a); splitTrackAt(t, b);
    t.clips = t.clips.filter((c) => !(c.start >= a - 1e-6 && clipEnd(c) <= b + 1e-6));
    if (ripple) t.clips.forEach((c) => { if (c.start >= b - 1e-6) c.start -= b - a; });
  }
  if (ripple && tracks === S.tracks) {
    const map = (x) => (x <= a ? x : x >= b ? x - (b - a) : a);
    S.cues = S.cues.map((c) => ({ ...c, start: map(c.start), end: map(c.end) })).filter((c) => c.end - c.start > 0.02);
  }
}

/** The clips an operation acts on: the selected range on the current track, else the selected clip. Splits as needed. */
function targetClips() {
  if (S.range) {
    const t = curTrack(), { a, b } = S.range;
    splitTrackAt(t, a); splitTrackAt(t, b);
    return t.clips.filter((c) => c.start >= a - 1e-6 && clipEnd(c) <= b + 1e-6).map((clip) => ({ track: t, clip }));
  }
  const f = findClip();
  return f ? [f] : [];
}
const clipAudio = (c) => { const a = Math.round(c.off * S.sr), n = Math.round(c.len * S.sr); return SOURCES.get(c.src).data.map((d) => { const o = new Float32Array(n); o.set(d.subarray(a, a + n)); return o; }); };
/** Points a clip at newly processed audio. */
function replaceAudio(clip, data, label) {
  const src = addSource(data, label || clip.name);
  Object.assign(clip, { src, off: 0, len: sourceLen(src), name: label || clip.name });
  clip.fadeIn = Math.min(clip.fadeIn, clip.len); clip.fadeOut = Math.min(clip.fadeOut, clip.len);
  return clip;
}
