// @AS-07: TRACK TOOLS — merge, padded-track ZIP, auto-ducking, centre/side split, batch, loop presets, noise profiles
/** True when a track can be written as one channel without changing how it sounds. */
const isMonoTrack = (t) => !t.pan && t.clips.every((c) => SOURCES.get(c.src).data.length === 1);
/** Renders tracks over [a, b] as they sound, ignoring mute and solo. */
function renderTracks(list, a, b) {
  let data = mixdown(list.map((t) => ({ ...t, mute: false, solo: false })), SOURCES, S.sr, a, b);
  if (list.every(isMonoTrack)) data = [data[0].map((v) => v * Math.SQRT2)]; // undo the centre pan law
  return peakOf(data) > 0.999 ? fxLimit(data, S.sr, -0.3) : data;
}

function mergeTracks(list, name) {
  if (!need(list.length > 1, "Merging needs two or more tracks.")) return;
  const clips = list.flatMap((t) => t.clips);
  if (!need(clips.length, "Those tracks are empty.")) return;
  busy("Merging tracks…", async () => {
    edit(() => {
      const a = Math.min(...clips.map((c) => c.start)), b = Math.max(...clips.map(clipEnd));
      const data = renderTracks(list, a, b);
      const track = newTrack(name);
      track.clips.push(makeClip(addSource(data, name), a));
      const at = S.tracks.indexOf(list[0]);
      S.tracks = S.tracks.filter((t) => !list.includes(t));
      S.tracks.splice(Math.min(at, S.tracks.length), 0, track);
      S.trackId = track.id; S.clipId = track.clips[0].id; S.range = null;
    });
    toast("Tracks merged. Undo brings them back.", "success");
  });
}

/** One full-length file per track, so they line up when dropped into another editor. */
function exportTrackZip() {
  const tracks = S.tracks.filter((t) => t.clips.length), end = projectEnd();
  if (!need(tracks.length, "There is nothing to export.")) return;
  const format = $("zipFormat").value;
  busy("Writing the tracks…", async () => {
    const files = [], taken = new Set();
    for (const [i, t] of tracks.entries()) {
      $("busyText").textContent = `Writing track ${i + 1} of ${tracks.length}…`;
      await tick();
      const data = renderTracks([t], 0, end);
      files.push({ name: uniqueName(`${String(i + 1).padStart(2, "0")}_${fileSafe(t.name)}`, format === "flac" ? "flac" : "wav", taken), data: format === "flac" ? encodeFlac(data, S.sr) : encodeWav(data, S.sr, +format.slice(3)) });
    }
    download(makeZip(files), `${safeName()}_tracks.zip`, "application/zip");
    toast(`Saved ${files.length} tracks, each ${end.toFixed(2)} s long.`, "success");
  });
}

/** Lowers the current track while the trigger tracks have sound. */
function duckTrack() {
  const target = curTrack(), pick = $("duckBy").value;
  const triggers = audibleTracks(S.tracks).filter((t) => t !== target && t.clips.length && (pick === "all" || t.id === pick));
  if (!need(target.clips.length, "Select the track to turn down (usually the music).")) return;
  if (!need(triggers.length, "No other track with audio to duck under.")) return;
  const floor = dbToGain(-Math.abs(num("duckAmount"))), thresh = dbToGain(num("duckTh")), release = Math.max(0.05, num("duckRelease"));
  busy("Ducking…", async () => {
    const end = projectEnd();
    const [L, R] = mixdown(triggers, SOURCES, S.sr, 0, end);
    const hop = Math.round(S.sr * 0.01), frames = Math.ceil(L.length / hop), want = new Float32Array(frames);
    for (let f = 0; f < frames; f++) {
      let sum = 0, n = 0;
      for (let i = f * hop; i < Math.min(L.length, (f + 1) * hop); i++) { sum += L[i] * L[i] + R[i] * R[i]; n++; }
      want[f] = Math.sqrt(sum / (n || 1)) > thresh ? 1 : 0;
    }
    // hold across short pauses, start fading 150 ms early, recover over the release time
    const active = new Float32Array(frames), lead = 15, hold = 30;
    for (let f = 0, left = 0; f < frames; f++) { if (want[f]) left = hold; else left--; active[f] = left > 0 ? 1 : 0; }
    for (let f = 0; f < frames; f++) if (active[f] && !(f && active[f - 1])) for (let k = 1; k <= lead && f - k >= 0; k++) active[f - k] = Math.max(active[f - k], 1 - k / lead);
    const down = 1 / lead, up = 0.01 / release;
    for (let f = 0, v = 0; f < frames; f++) { v = active[f] > v ? Math.min(active[f], v + down) : Math.max(active[f], v - up); active[f] = v; }
    edit(() => {
      for (const clip of target.clips) {
        const first = clip.start * S.sr;
        const data = clipAudio(clip).map((d) => d.map((v, i) => {
          const p = (first + i) / hop, k = Math.floor(p), m = p - k;
          const e = (active[k] || 0) * (1 - m) + (active[k + 1] || 0) * m;
          return v * (1 + (floor - 1) * e);
        }));
        replaceAudio(clip, data, clip.name);
      }
    });
    toast(`Ducked “${target.name}”. Undo reverses it.`, "success");
  });
}

/** Mid/side split of a stereo clip. The two results added together give the original back. */
function splitCentreSides() {
  const f = findClip();
  if (!need(f, "Select a stereo clip first.")) return;
  if (!need(SOURCES.get(f.clip.src).data.length > 1, "That clip is mono, so there is no centre or side to separate.")) return;
  busy("Splitting…", async () => {
    edit(() => {
      const [L, R] = clipAudio(f.clip);
      const mid = L.map((v, i) => (v + R[i]) / 2), side = L.map((v, i) => (v - R[i]) / 2);
      const part = (name, data) => {
        const t = { ...newTrack(name), gain: f.track.gain, pan: f.track.pan };
        const c = makeClip(addSource(data, `${f.clip.name} (${name.toLowerCase()})`), f.clip.start, { gain: f.clip.gain, fadeIn: f.clip.fadeIn, fadeOut: f.clip.fadeOut });
        t.clips.push(c); return t;
      };
      const centre = part("Centre", [mid, mid.slice()]), sides = part("Sides", [side, side.map((v) => -v)]);
      f.track.clips.splice(f.track.clips.indexOf(f.clip), 1);
      S.tracks.splice(S.tracks.indexOf(f.track) + 1, 0, centre, sides);
      if (!f.track.clips.length) S.tracks.splice(S.tracks.indexOf(f.track), 1);
      S.trackId = centre.id; S.clipId = centre.clips[0].id;
    });
    toast("Split into Centre and Sides tracks. Mute either one to hear the other.", "success");
  });
}

// ---- Batch processing ------------------------------------------------------
function trimEnds(chs, sr) {
  const loud = (i) => chs.some((c) => Math.abs(c[i]) > 0.004);
  let a = 0, b = chs[0].length;
  while (a < b && !loud(a)) a++;
  while (b > a && !loud(b - 1)) b--;
  if (b <= a) return chs;
  a = Math.max(0, a - Math.round(sr * 0.05)); b = Math.min(chs[0].length, b + Math.round(sr * 0.1));
  return chs.map((c) => c.slice(a, b));
}
async function runBatch() {
  const files = await pickFiles("audio/*,video/*,.wav,.mp3,.m4a,.aac,.ogg,.opus,.flac,.aif,.aiff,.amr,.wma,.caf,.ac3,.mka,.mkv", true);
  if (!files.length) return;
  const steps = [["batDc", FX.dc], ["batHp", (d) => fxHighpass(d, S.sr, 80)], ["batNr", FX.denoise], ["batGate", FX.gate], ["batTrim", (d) => trimEnds(d, S.sr)], ["batNorm", FX.normalize]].filter(([id]) => $(id).checked).map(([, fn]) => fn);
  const format = $("batFormat").value, rate = format === "mp3" ? (S.sr === 32000 || S.sr === 48000 ? S.sr : 44100) : S.sr;
  busy("Processing…", async () => {
    const out = [], failed = [], taken = new Set();
    for (const [i, file] of files.entries()) {
      $("busyText").textContent = `Processing ${i + 1} of ${files.length}: ${file.name}`;
      await tick();
      try {
        let data = await decodeFile(file);
        for (const fn of steps) data = fn(data);
        if (peakOf(data) > 0.999) data = fxLimit(data, S.sr, -0.3);
        if (rate !== S.sr) data = data.map((d) => resampleLinear(d, S.sr / rate));
        const bytes = format === "mp3" ? new Uint8Array(await new Blob([encodeMp3(data, rate, 192)]).arrayBuffer()) : format === "flac" ? encodeFlac(data, rate) : encodeWav(data, rate, 16);
        out.push({ name: uniqueName(fileSafe(file.name.replace(/\.[^.]+$/, "")), format === "wav16" ? "wav" : format, taken), data: bytes });
      } catch (e) { console.error(e); failed.push(file.name); }
    }
    if (out.length) download(makeZip(out), `processed_${out.length}_files.zip`, "application/zip");
    if (failed.length) toast(`Could not process: ${failed.join(", ")}`, "error");
    if (out.length) toast(`Processed ${out.length} file${out.length > 1 ? "s" : ""}.`, "success");
  });
}

// ---- Saved loops -------------------------------------------------------------
function saveLoop() {
  if (!need(S.range || findClip(), "Select a range or a clip to save as a loop.")) return;
  const f = findClip(), r = S.range || { a: f.clip.start, b: clipEnd(f.clip) };
  let n = S.loops.length + 1;
  while (S.loops.some((l) => l.name === `Loop ${n}`)) n++;
  edit(() => S.loops.push({ id: uid("l"), name: $("loopName").value.trim() || `Loop ${n}`, a: r.a, b: r.b }));
  $("loopName").value = "";
}

// ---- Noise profiles (kept on this device) -------------------------------------
const NOISE_KEY = "lsas_noise_profiles";
function noiseList() { try { return JSON.parse(localStorage.getItem(NOISE_KEY)) || []; } catch (_) { return []; } }
function storeNoiseList(list) { try { localStorage.setItem(NOISE_KEY, JSON.stringify(list)); return true; } catch (_) { toast("This browser will not let the page keep profiles.", "error"); return false; } }
function saveNoiseProfile() {
  if (!need(S.noise, "Learn noise from a selection first.")) return;
  const list = noiseList(), name = $("noiseName").value.trim() || `Profile ${list.length + 1}`;
  const item = { name, sr: S.sr, data: Array.from(S.noise, (v) => +v.toPrecision(5)) };
  const at = list.findIndex((p) => p.name === name);
  if (at >= 0) list[at] = item; else list.push(item);
  if (storeNoiseList(list)) { $("noiseName").value = ""; renderNoiseProfiles(name); toast(`Saved “${name}”.`, "success"); }
}
function useNoiseProfile() {
  const p = noiseList().find((x) => x.name === $("noiseSel").value);
  if (!need(p, "No saved profile selected.")) return;
  S.noise = Float32Array.from(p.data);
  renderPanels();
  toast(p.sr === S.sr ? `Using “${p.name}”.` : `Using “${p.name}”. It was learned at ${p.sr} Hz, so results may differ.`);
}
function deleteNoiseProfile() {
  const name = $("noiseSel").value;
  if (name && storeNoiseList(noiseList().filter((x) => x.name !== name))) renderNoiseProfiles();
}
function renderNoiseProfiles(pick) {
  const list = noiseList(), sel = $("noiseSel"), keep = pick || sel.value;
  sel.innerHTML = list.length ? list.map((p) => `<option value="${escapeHtml(p.name)}">${escapeHtml(p.name)}</option>`).join("") : `<option value="">No saved profiles</option>`;
  if (list.some((p) => p.name === keep)) sel.value = keep;
}
