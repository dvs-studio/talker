// @AS-01: DSP. Pure functions on Float32Array channels (no DOM, no Web Audio).
const dbToGain = (db) => Math.pow(10, db / 20);
const gainToDb = (g) => (g > 1e-7 ? 20 * Math.log10(g) : -140);
const peakOf = (chs) => { let p = 0; for (const c of chs) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > p) p = a; } return p; };
const eachCh = (chs, fn) => chs.map((c) => fn(c));

// RBJ cookbook biquad
function biquad(x, sr, type, freq, q = 0.707, gainDb = 0) {
  const w = 2 * Math.PI * Math.min(freq, sr * 0.45) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q), A = Math.pow(10, gainDb / 40), sq = 2 * Math.sqrt(A) * al;
  let b0, b1, b2, a0, a1, a2;
  if (type === "lowpass") { b1 = 1 - cs; b0 = b2 = b1 / 2; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (type === "highpass") { b1 = -(1 + cs); b0 = b2 = (1 + cs) / 2; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (type === "bandpass") { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (type === "notch") { b0 = 1; b1 = -2 * cs; b2 = 1; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (type === "peaking") { b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A; }
  else if (type === "lowshelf") { b0 = A * ((A + 1) - (A - 1) * cs + sq); b1 = 2 * A * ((A - 1) - (A + 1) * cs); b2 = A * ((A + 1) - (A - 1) * cs - sq); a0 = (A + 1) + (A - 1) * cs + sq; a1 = -2 * ((A - 1) + (A + 1) * cs); a2 = (A + 1) + (A - 1) * cs - sq; }
  else { b0 = A * ((A + 1) + (A - 1) * cs + sq); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - sq); a0 = (A + 1) - (A - 1) * cs + sq; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - sq; }
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

const fxGain = (chs, db) => { const g = dbToGain(db); return eachCh(chs, (c) => c.map((v) => v * g)); };
function fxNormalize(chs, targetDb = -1) { const p = peakOf(chs); return p > 1e-5 ? fxGain(chs, targetDb - gainToDb(p)) : eachCh(chs, (c) => c.slice()); }
const fxReverse = (chs) => eachCh(chs, (c) => c.slice().reverse());
const fxSilence = (chs) => eachCh(chs, (c) => new Float32Array(c.length));
function fxDcRemove(chs) { return eachCh(chs, (c) => { let m = 0; for (let i = 0; i < c.length; i++) m += c[i]; m /= c.length || 1; return c.map((v) => v - m); }); }
const fxHighpass = (chs, sr, f) => eachCh(chs, (c) => biquad(biquad(c, sr, "highpass", f, 0.54), sr, "highpass", f, 1.31));
const fxLowpass = (chs, sr, f) => eachCh(chs, (c) => biquad(biquad(c, sr, "lowpass", f, 0.54), sr, "lowpass", f, 1.31));
function fxEq(chs, sr, low, mid, high, midFreq = 1200) {
  return eachCh(chs, (c) => biquad(biquad(biquad(c, sr, "lowshelf", 160, 0.707, low), sr, "peaking", midFreq, 0.9, mid), sr, "highshelf", 5000, 0.707, high));
}
function fxDehum(chs, sr, base = 50) {
  return eachCh(chs, (c) => { let y = c; for (let h = 1; h <= 6 && base * h < sr / 2; h++) y = biquad(y, sr, "notch", base * h, 25 + 5 * h); return y; });
}

/** Feed-forward compressor with linked channels. ratio >= 20 behaves as a limiter. */
function fxCompress(chs, sr, { threshold = -18, ratio = 3, attack = 0.008, release = 0.15, makeup = 0 } = {}) {
  const n = chs[0].length, out = chs.map(() => new Float32Array(n));
  const aA = Math.exp(-1 / (sr * attack)), aR = Math.exp(-1 / (sr * release)), mk = dbToGain(makeup);
  let env = 0;
  for (let i = 0; i < n; i++) {
    let s = 0; for (const c of chs) s = Math.max(s, Math.abs(c[i]));
    env = s > env ? aA * env + (1 - aA) * s : aR * env + (1 - aR) * s;
    const over = gainToDb(env) - threshold;
    const g = (over > 0 ? dbToGain(over / ratio - over) : 1) * mk;
    for (let k = 0; k < chs.length; k++) out[k][i] = chs[k][i] * g;
  }
  return out;
}
/** Look-ahead peak limiter: output never exceeds the ceiling. */
function fxLimit(chs, sr, ceilingDb = -1) {
  const n = chs[0].length, ceil = dbToGain(ceilingDb), look = Math.max(1, Math.round(sr * 0.004)), rel = Math.exp(-1 / (sr * 0.08));
  const need = new Float32Array(n).fill(1);
  for (let i = 0; i < n; i++) { let s = 0; for (const c of chs) s = Math.max(s, Math.abs(c[i])); if (s > ceil) need[i] = ceil / s; }
  let g = 1;
  const gain = new Float32Array(n);
  for (let i = n - 1, hold = 1, left = 0; i >= 0; i--) { // spread each reduction backwards over the look-ahead
    if (need[i] <= hold || left <= 0) { hold = need[i]; left = look; } else left--;
    gain[i] = Math.min(need[i], hold);
  }
  for (let i = 0; i < n; i++) { g = gain[i] < g ? gain[i] : Math.min(gain[i], 1 - (1 - g) * rel); gain[i] = g; }
  return chs.map((c) => c.map((v, i) => Math.max(-ceil, Math.min(ceil, v * gain[i]))));
}
function fxGate(chs, sr, threshold = -45, floorDb = -40) {
  const n = chs[0].length, out = chs.map(() => new Float32Array(n));
  const th = dbToGain(threshold), floor = dbToGain(floorDb), aEnv = Math.exp(-1 / (sr * 0.03)), aOpen = Math.exp(-1 / (sr * 0.004)), aShut = Math.exp(-1 / (sr * 0.09));
  let env = 0, g = floor;
  for (let i = 0; i < n; i++) {
    let s = 0; for (const c of chs) s = Math.max(s, Math.abs(c[i]));
    env = Math.max(s, env * aEnv);
    const t = env >= th ? 1 : floor;
    g = t > g ? aOpen * g + (1 - aOpen) * t : aShut * g + (1 - aShut) * t;
    for (let k = 0; k < chs.length; k++) out[k][i] = chs[k][i] * g;
  }
  return out;
}

// In-place radix-2 FFT
function fft(re, im, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (inverse ? 2 : -2) * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const p = i + k, q = p + len / 2;
        const tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr;
        re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
const FFT_N = 2048, FFT_HOP = 512;
const hann = (() => { const w = new Float32Array(FFT_N); for (let i = 0; i < FFT_N; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / FFT_N); return w; })();

/** Average magnitude spectrum of a noise-only sample. */
function noiseProfile(x) {
  const mag = new Float32Array(FFT_N / 2 + 1);
  let frames = 0;
  for (let o = 0; o === 0 || o + FFT_N <= x.length; o += FFT_HOP) {
    const re = new Float32Array(FFT_N), im = new Float32Array(FFT_N);
    for (let i = 0; i < FFT_N; i++) re[i] = (x[o + i] || 0) * hann[i];
    fft(re, im);
    for (let b = 0; b < mag.length; b++) mag[b] += Math.hypot(re[b], im[b]);
    frames++;
  }
  return mag.map((v) => v / frames);
}
/** Profile taken from the quietest tenth of the frames, for when no noise sample was marked. */
function autoNoiseProfile(x) {
  const frames = [];
  for (let o = 0; o + FFT_N <= x.length; o += FFT_N) { let e = 0; for (let i = 0; i < FFT_N; i++) e += x[o + i] * x[o + i]; if (e > 1e-9) frames.push([e, o]); }
  if (!frames.length) return new Float32Array(FFT_N / 2 + 1);
  frames.sort((a, b) => a[0] - b[0]);
  const pick = frames.slice(0, Math.max(1, Math.floor(frames.length * 0.1)));
  const joined = new Float32Array(pick.length * FFT_N);
  pick.forEach(([, o], k) => joined.set(x.subarray(o, o + FFT_N), k * FFT_N));
  return noiseProfile(joined);
}
/** Spectral-gain noise reduction. amountDb = maximum attenuation of noise-only bins. */
function denoiseChannel(x, profile, amountDb = 18, sensitivity = 4.5) {
  const n = x.length, out = new Float32Array(n), norm = new Float32Array(n), floor = dbToGain(-amountDb);
  const prev = new Float32Array(profile.length).fill(1);
  for (let o = -FFT_N + FFT_HOP; o < n; o += FFT_HOP) {
    const re = new Float32Array(FFT_N), im = new Float32Array(FFT_N);
    for (let i = 0; i < FFT_N; i++) { const j = o + i; re[i] = (j >= 0 && j < n ? x[j] : 0) * hann[i]; }
    fft(re, im);
    const g = new Float32Array(profile.length);
    for (let b = 0; b < g.length; b++) {
      const p = re[b] * re[b] + im[b] * im[b], np = profile[b] * profile[b] * sensitivity;
      const raw = Math.max(floor, p > 0 ? Math.sqrt(Math.max(0, p - np) / p) : floor);
      g[b] = prev[b] = raw > prev[b] ? raw : 0.6 * prev[b] + 0.4 * raw; // slow release limits "musical noise"
    }
    for (let b = 0; b < g.length; b++) {
      const s = (g[Math.max(0, b - 1)] + g[b] * 2 + g[Math.min(g.length - 1, b + 1)]) / 4;
      re[b] *= s; im[b] *= s;
      if (b > 0 && b < FFT_N / 2) { re[FFT_N - b] = re[b]; im[FFT_N - b] = -im[b]; }
    }
    fft(re, im, true);
    for (let i = 0; i < FFT_N; i++) { const j = o + i; if (j >= 0 && j < n) { out[j] += re[i] * hann[i]; norm[j] += hann[i] * hann[i]; } }
  }
  for (let i = 0; i < n; i++) if (norm[i] > 1e-6) out[i] /= norm[i];
  return out;
}
const fxDenoise = (chs, profile, amountDb) => eachCh(chs, (c) => denoiseChannel(c, profile || autoNoiseProfile(c), amountDb));

// Voice effects
const fxSpeed = (chs, sr, speed) => eachCh(chs, (c) => timeStretch(c, sr, 1 / speed));
/** Pitch shift keeping length: stretch by the ratio, then read back faster. */
function fxPitch(chs, sr, semitones) {
  const r = Math.pow(2, semitones / 12);
  return eachCh(chs, (c) => { const y = resampleLinear(timeStretch(c, sr, r), r), o = new Float32Array(c.length); o.set(y.subarray(0, c.length)); return o; });
}
function fxRobot(chs, sr, hz = 60) { return eachCh(chs, (c) => c.map((v, i) => v * (0.25 + 0.75 * Math.sin(2 * Math.PI * hz * i / sr)) * 1.3)); }
function fxTremolo(chs, sr, hz = 6, depth = 0.6) { return eachCh(chs, (c) => c.map((v, i) => v * (1 - depth * (0.5 + 0.5 * Math.sin(2 * Math.PI * hz * i / sr))))); }
function fxRadio(chs, sr) { return fxLimit(eachCh(fxLowpass(fxHighpass(chs, sr, 400), sr, 3200), (c) => c.map((v) => Math.tanh(v * 4) * 0.6)), sr, -3); }
function fxEcho(chs, sr, delay = 0.25, feedback = 0.4, mix = 0.5) {
  const d = Math.max(1, Math.round(sr * delay)), repeats = Math.ceil(Math.log(0.02) / Math.log(Math.max(0.05, feedback)));
  return fxLimit(eachCh(chs, (c) => {
    const y = new Float32Array(c.length + d * repeats); y.set(c);
    for (let k = 1; k <= repeats; k++) { const g = mix * Math.pow(feedback, k - 1); for (let i = 0; i < c.length; i++) y[i + d * k] += c[i] * g; }
    return y;
  }), sr, -1);
}
/** Schroeder reverb: four combs into two all-pass filters. */
function fxReverb(chs, sr, size = 0.7, mix = 0.3) {
  const tail = Math.round(sr * (0.4 + size * 1.8));
  return fxLimit(chs.map((c, ch) => {
    const n = c.length + tail, wet = new Float32Array(n);
    for (const ms of [29.7, 37.1, 41.1, 43.7]) {
      const d = Math.round(sr * (ms + ch * 0.7) / 1000), fb = Math.pow(0.001, d / sr / (0.3 + size * 1.7)), buf = new Float32Array(d);
      let lp = 0;
      for (let i = 0; i < n; i++) { const k = i % d, v = buf[k]; lp = v * 0.7 + lp * 0.3; buf[k] = (i < c.length ? c[i] : 0) + lp * fb; wet[i] += v / 4; }
    }
    for (const ms of [5, 1.7]) {
      const d = Math.round(sr * ms / 1000), buf = new Float32Array(d);
      for (let i = 0; i < n; i++) { const k = i % d, v = buf[k], inp = wet[i]; wet[i] = v - 0.7 * inp; buf[k] = inp + 0.7 * wet[i]; }
    }
    return wet.map((v, i) => (i < c.length ? c[i] * (1 - mix * 0.5) : 0) + v * mix);
  }), sr, -1);
}

// Mixer. Pan law matches Web Audio's StereoPannerNode so export sounds like playback.
function panMix(l, r, pan, stereo) {
  if (!stereo) { const a = (pan + 1) * Math.PI / 4; return [l * Math.cos(a), l * Math.sin(a)]; }
  const a = (pan <= 0 ? pan + 1 : pan) * Math.PI / 2;
  return pan <= 0 ? [l + r * Math.cos(a), r * Math.sin(a)] : [l * Math.cos(a), r + l * Math.sin(a)];
}
function fadeGain(clip, t) {
  let g = 1;
  if (clip.fadeIn > 0 && t < clip.fadeIn) g *= t / clip.fadeIn;
  if (clip.fadeOut > 0 && t > clip.len - clip.fadeOut) g *= Math.max(0, (clip.len - t) / clip.fadeOut);
  return g;
}
const audibleTracks = (tracks) => { const solo = tracks.some((t) => t.solo); return tracks.filter((t) => (solo ? t.solo : !t.mute)); };
function mixdown(tracks, sources, sr, from, to) {
  const n = Math.max(1, Math.round((to - from) * sr)), L = new Float32Array(n), R = new Float32Array(n);
  for (const tr of audibleTracks(tracks)) {
    const tg = dbToGain(tr.gain);
    for (const c of tr.clips) {
      const src = sources.get(c.src);
      if (!src) continue;
      const a = src.data[0], b = src.data[1], stereo = !!b, g = tg * dbToGain(c.gain || 0);
      const first = Math.round((c.start - from) * sr), off = Math.round(c.off * sr), len = Math.round(c.len * sr);
      for (let i = Math.max(0, -first); i < len && first + i < n; i++) {
        const k = g * fadeGain(c, i / sr), l = (a[off + i] || 0) * k;
        const [pl, pr] = panMix(l, stereo ? (b[off + i] || 0) * k : l, tr.pan, stereo);
        L[first + i] += pl; R[first + i] += pr;
      }
    }
  }
  return [L, R];
}
