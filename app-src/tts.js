  // @BM-18: OFFLINE SPEECH ENGINE (TEXT -> PHONEMES -> PROSODY -> KLATT FORMANT SYNTHESIS)
  // Pure JavaScript, no DOM access. The same phoneme timings drive both audio and visemes.

  const TTS_SR = 22050;

  const LEXICON = {
    map: new Map(),
    ready: false,
    custom: {}, // { word: "AA1 B ..." }
    load(text) {
      for (const line of text.split("\n")) {
        const i = line.indexOf(" ");
        if (i > 0) this.map.set(line.slice(0, i), line.slice(i + 1));
      }
      this.ready = true;
    },
    get(word) {
      return this.custom[word] || this.map.get(word) || null;
    }
  };

  const LETTER_NAMES = {
    a: "EY1", b: "B IY1", c: "S IY1", d: "D IY1", e: "IY1", f: "EH1 F", g: "JH IY1", h: "EY1 CH", i: "AY1",
    j: "JH EY1", k: "K EY1", l: "EH1 L", m: "EH1 M", n: "EH1 N", o: "OW1", p: "P IY1", q: "K Y UW1", r: "AA1 R",
    s: "EH1 S", t: "T IY1", u: "Y UW1", v: "V IY1", w: "D AH1 B AH0 L Y UW0", x: "EH1 K S", y: "W AY1", z: "Z IY1"
  };

  /** Rule-based letter-to-sound for words missing from the dictionary. */
  function letterToSound(word) {
    const w = String(word).toLowerCase().replace(/[^a-z]/g, "");
    if (!w) return "";
    if (!/[aeiouy]/.test(w)) return w.split("").map((c) => LETTER_NAMES[c]).join(" ");
    const rules = [
      ["tion", "SH AH0 N"], ["sion", "ZH AH0 N"], ["ture", "CH ER0"], ["ough", "OW1"], ["augh", "AO1"], ["eigh", "EY1"], ["igh", "AY1"],
      ["tch", "CH"], ["dge", "JH"], ["sch", "S K"], ["ch", "CH"], ["sh", "SH"], ["th", "TH"], ["ph", "F"], ["wh", "W"], ["ck", "K"],
      ["ng", "NG"], ["qu", "K W"], ["kn", "N"], ["wr", "R"], ["gh", "G"], ["ee", "IY1"], ["ea", "IY1"], ["oo", "UW1"], ["ai", "EY1"],
      ["ay", "EY1"], ["oa", "OW1"], ["oi", "OY1"], ["oy", "OY1"], ["ou", "AW1"], ["ow", "OW1"], ["au", "AO1"], ["aw", "AO1"],
      ["ie", "IY1"], ["ei", "EY1"], ["ey", "IY0"], ["ew", "UW1"], ["ue", "UW1"], ["ar", "AA1 R"], ["or", "AO1 R"], ["er", "ER0"],
      ["ir", "ER1"], ["ur", "ER1"]
    ];
    const single = { b: "B", d: "D", f: "F", h: "HH", j: "JH", k: "K", l: "L", m: "M", n: "N", p: "P", r: "R", s: "S", t: "T", v: "V", w: "W", z: "Z" };
    const short = { a: "AE1", e: "EH1", i: "IH1", o: "AA1", u: "AH1" };
    const long = { a: "EY1", e: "IY1", i: "AY1", o: "OW1", u: "UW1" };
    const out = [];
    let i = 0;
    while (i < w.length) {
      const hit = rules.find(([g]) => w.startsWith(g, i) && !(g === "kn" && i > 0));
      if (hit) { out.push(hit[1]); i += hit[0].length; continue; }
      const c = w[i], next = w[i + 1] || "", after = w[i + 2] || "";
      if (c === w[i - 1] && !"aeiouy".includes(c)) { i++; continue; } // doubled consonant
      if ("aeiou".includes(c)) {
        if (c === "e" && i === w.length - 1 && w.length > 2) { i++; continue; } // silent e
        const magicE = next && !"aeiouy".includes(next) && after === "e" && i + 3 >= w.length;
        const open = i === w.length - 1;
        out.push(magicE || open ? long[c] : short[c]);
      } else if (c === "y") out.push(i === 0 ? "Y" : i === w.length - 1 ? (w.length <= 3 ? "AY1" : "IY0") : "IH1");
      else if (c === "c") out.push("eiy".includes(next) && next ? "S" : "K");
      else if (c === "g") out.push("eiy".includes(next) && next ? "JH" : "G");
      else if (c === "q") out.push("K");
      else if (c === "x") out.push("K S");
      else if (single[c]) out.push(single[c]);
      i++;
    }
    return out.join(" ");
  }

  const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  function intToWords(n) {
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : "");
    if (n < 1000) return ONES[Math.floor(n / 100)] + " hundred" + (n % 100 ? " " + intToWords(n % 100) : "");
    for (const [v, name] of [[1e9, "billion"], [1e6, "million"], [1e3, "thousand"]]) {
      if (n >= v) return intToWords(Math.floor(n / v)) + " " + name + (n % v ? " " + intToWords(n % v) : "");
    }
    return String(n);
  }
  function numberToWords(token) {
    const raw = token.replace(/,/g, "");
    const [whole, frac] = raw.split(".");
    const n = Number(whole);
    if (!Number.isFinite(n) || whole.length > 12) return raw.split("").map((d) => ONES[Number(d)] || "").join(" ");
    let out;
    if (!frac && whole.length === 4 && n >= 1100 && n <= 2099 && n % 1000 >= 10) {
      const hi = Math.floor(n / 100), lo = n % 100;
      out = intToWords(hi) + " " + (lo === 0 ? "hundred" : lo < 10 ? "oh " + ONES[lo] : intToWords(lo));
    } else out = intToWords(n);
    if (frac) out += " point " + frac.split("").map((d) => ONES[Number(d)]).join(" ");
    return out;
  }
  const ABBREV = { "mr.": "mister", "mrs.": "missus", "dr.": "doctor", "st.": "street", "vs.": "versus", "etc.": "et cetera", "jr.": "junior", "sr.": "senior", "prof.": "professor" };

  /** Splits display text into tokens; each keeps its spoken form(s) and trailing punctuation. */
  function normalizeText(text) {
    const tokens = [];
    const pre = String(text || "")
      .replace(/<[^>]*>/g, " ")
      .replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
      .replace(/\$(\d[\d,]*(?:\.\d+)?)/g, "$1 dollars")
      .replace(/(\d)\s*%/g, "$1 percent")
      .replace(/&/g, " and ")
      .replace(/\s[—–-]+\s|—|–/g, ", ")
      .replace(/…|\.{3}/g, ". ");
    for (let raw of pre.split(/\s+/)) {
      if (!raw) continue;
      const low = raw.toLowerCase();
      let punct = "";
      let spoken = ABBREV[low];
      if (!spoken) {
        const pm = raw.match(/[.,;:!?]+["')\]]*$/);
        punct = pm ? pm[0].replace(/["')\]]/g, "") : "";
        const core = raw.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9']+$/g, "");
        if (!core) {
          if (punct && tokens.length) tokens[tokens.length - 1].punct += punct;
          continue;
        }
        if (/^\d[\d,]*(\.\d+)?$/.test(core)) spoken = numberToWords(core);
        else if (/^\d+(st|nd|rd|th)$/i.test(core)) {
          const words = numberToWords(core.replace(/\D/g, "")).split(" ");
          const irregular = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
          const last = words.pop();
          words.push(irregular[last] || last.replace(/y$/, "ie") + "th");
          spoken = words.join(" ");
        } else spoken = core.replace(/(\d+)/g, (m) => " " + numberToWords(m) + " ").replace(/[-_/.]+/g, " ").trim();
        raw = core;
      }
      tokens.push({ display: raw, spoken: spoken.split(/\s+/).filter(Boolean), punct });
    }
    return tokens;
  }

  /** Returns { phones: ["AA1",...], known } for one spoken word. */
  function wordPhones(word) {
    const clean = String(word).toLowerCase().replace(/[^a-z']/g, "");
    if (!clean) return { phones: [], known: true };
    let p = LEXICON.get(clean);
    if (!p && /^[A-Z]{2,5}$/.test(word)) p = clean.split("").map((c) => LETTER_NAMES[c]).join(" ");
    if (!p && clean.endsWith("'s")) {
      const base = LEXICON.get(clean.slice(0, -2));
      if (base) p = base + " Z";
    }
    if (p) return { phones: p.split(" "), known: true };
    return { phones: letterToSound(clean).split(" ").filter(Boolean), known: false };
  }

  // ---- Acoustic inventory ---------------------------------------------------------------
  // f: [F1,F2,F3] (+ end target g for diphthongs), d/min: inherent & minimum duration (ms)
  const PH = {
    IY: { v: 1, f: [285, 2250, 2950], g: [270, 2320, 3000], d: 150, min: 60 },
    IH: { v: 1, f: [405, 1990, 2560], d: 120, min: 45 },
    EH: { v: 1, f: [560, 1800, 2500], d: 140, min: 65 },
    EY: { v: 1, f: [480, 1850, 2550], g: [320, 2200, 2700], d: 185, min: 90 },
    AE: { v: 1, f: [690, 1700, 2450], g: [650, 1660, 2430], d: 200, min: 80 },
    AA: { v: 1, f: [730, 1180, 2540], d: 200, min: 90 },
    AO: { v: 1, f: [580, 880, 2520], d: 200, min: 90 },
    AH: { v: 1, f: [620, 1220, 2550], d: 120, min: 55 },
    OW: { v: 1, f: [540, 1100, 2400], g: [380, 850, 2350], d: 190, min: 80 },
    UH: { v: 1, f: [450, 1150, 2380], d: 130, min: 55 },
    UW: { v: 1, f: [330, 1250, 2250], g: [310, 900, 2200], d: 175, min: 70 },
    ER: { v: 1, f: [470, 1350, 1650], d: 165, min: 75 },
    AY: { v: 1, f: [730, 1150, 2500], g: [400, 1950, 2600], d: 220, min: 130 },
    AW: { v: 1, f: [730, 1400, 2500], g: [430, 950, 2350], d: 230, min: 110 },
    OY: { v: 1, f: [550, 880, 2400], g: [400, 1850, 2500], d: 240, min: 140 },
    W:  { son: 1, f: [300, 640, 2200], d: 80, min: 55, av: 0.62 },
    Y:  { son: 1, f: [270, 2100, 3000], d: 75, min: 40, av: 0.62 },
    R:  { son: 1, f: [330, 1100, 1450], d: 80, min: 35, av: 0.7 },
    L:  { son: 1, f: [350, 1000, 2850], d: 75, min: 40, av: 0.66 },
    M:  { nas: 1, f: [270, 1100, 2150], d: 70, min: 55, av: 0.72 },
    N:  { nas: 1, f: [270, 1600, 2600], d: 60, min: 45, av: 0.72 },
    NG: { nas: 1, f: [270, 2100, 2600], d: 80, min: 60, av: 0.72 },
    HH: { asp: 1, f: [500, 1500, 2500], d: 70, min: 30 },
    F:  { fr: 1, f: [340, 1100, 2150], d: 100, min: 70, noise: [[1400, 2500, 0.10], [7000, 5000, 0.16]], byp: 0.035 },
    V:  { fr: 1, vd: 1, f: [300, 1100, 2150], d: 65, min: 40, noise: [[1400, 2500, 0.05], [7000, 5000, 0.07]], byp: 0.015 },
    TH: { fr: 1, f: [320, 1450, 2550], d: 90, min: 60, noise: [[5000, 3000, 0.12], [8000, 4000, 0.12]], byp: 0.025 },
    DH: { fr: 1, vd: 1, f: [300, 1450, 2550], d: 45, min: 25, noise: [[5000, 3000, 0.04]], byp: 0.01 },
    S:  { fr: 1, f: [320, 1650, 2600], d: 110, min: 65, noise: [[5600, 1300, 0.85], [7600, 2000, 0.55]], byp: 0 },
    Z:  { fr: 1, vd: 1, f: [280, 1650, 2600], d: 80, min: 45, noise: [[5600, 1300, 0.45], [7600, 2000, 0.3]], byp: 0 },
    SH: { fr: 1, f: [320, 1850, 2550], d: 110, min: 75, noise: [[2600, 700, 0.75], [3600, 900, 0.55], [5200, 1800, 0.2]], byp: 0 },
    ZH: { fr: 1, vd: 1, f: [280, 1850, 2550], d: 75, min: 45, noise: [[2600, 700, 0.4], [3600, 900, 0.3]], byp: 0 },
    P:  { stop: 1, f: [320, 900, 2150], d: 80, min: 50, burst: [[900, 1200, 0.3], [2500, 3000, 0.12]], vot: 50 },
    B:  { stop: 1, vd: 1, f: [250, 900, 2150], d: 70, min: 45, burst: [[800, 1000, 0.3]], vot: 0 },
    T:  { stop: 1, f: [320, 1700, 2600], d: 70, min: 45, burst: [[4500, 1800, 0.75], [6500, 2500, 0.45]], vot: 58 },
    D:  { stop: 1, vd: 1, f: [260, 1700, 2600], d: 60, min: 35, burst: [[4000, 1800, 0.45], [6000, 2500, 0.2]], vot: 0 },
    K:  { stop: 1, f: [320, 1900, 2350], d: 75, min: 50, burst: [[2000, 500, 0.8], [3800, 1200, 0.25]], vot: 65, velar: 1 },
    G:  { stop: 1, vd: 1, f: [260, 1900, 2350], d: 70, min: 40, burst: [[1900, 500, 0.5]], vot: 0, velar: 1 },
    CH: { stop: 1, aff: 1, f: [320, 1850, 2600], d: 135, min: 90, burst: [[2800, 800, 0.8], [3800, 1200, 0.5]], vot: 0 },
    JH: { stop: 1, aff: 1, vd: 1, f: [280, 1850, 2600], d: 110, min: 70, burst: [[2800, 800, 0.45], [3800, 1200, 0.3]], vot: 0 },
    PAU: { sil: 1, f: [500, 1500, 2500], d: 200, min: 40 }
  };

  const FUNCTION_WORDS = new Set("a an the and or but of to in on at for from by with as is are was were be been am do does did has have had i you he she it we they me him her us them my your his its our their this that these those can could will would shall should may might must if so than then there".split(" "));

  const TTS_VOICES = Object.freeze({
    adam:    { label: "Adam (adult male)",   f0: 112, formant: 1.0,  breath: 0.04, oq: 0.6,  tilt: 2600, rate: 1.0 },
    eve:     { label: "Eve (adult female)",  f0: 205, formant: 1.16, breath: 0.1,  oq: 0.66, tilt: 3000, rate: 1.0 },
    deep:    { label: "Deep (narrator)",     f0: 84,  formant: 0.88, breath: 0.03, oq: 0.55, tilt: 2200, rate: 0.93 },
    bright:  { label: "Bright (energetic)",  f0: 148, formant: 1.07, breath: 0.05, oq: 0.6,  tilt: 3600, rate: 1.08 },
    child:   { label: "Child",               f0: 275, formant: 1.3,  breath: 0.09, oq: 0.66, tilt: 3200, rate: 0.97 },
    elder:   { label: "Elder",               f0: 122, formant: 0.98, breath: 0.16, oq: 0.68, tilt: 1900, rate: 0.86, jitter: 0.035 },
    robot:   { label: "Robot",               f0: 105, formant: 1.0,  breath: 0,    oq: 0.5,  tilt: 3800, rate: 0.95, mono: true },
    whisper: { label: "Whisper",             f0: 130, formant: 1.05, breath: 1.0,  oq: 0.7,  tilt: 4000, rate: 0.94, whisper: true }
  });

  function makeRng(seed) {
    let s = seed >>> 0 || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }

  /**
   * Text -> timed phoneme segments with pitch targets.
   * opts: { rate } — returns { segs, words }
   */
  function planUtterance(text, voice, opts = {}) {
    const rate = Math.max(0.4, Math.min(2.5, (opts.rate || 1) * (voice.rate || 1)));
    const tokens = normalizeText(text);
    const words = [];
    const flat = [];
    tokens.forEach((tok, ti) => {
      const phones = [];
      let known = true;
      tok.spoken.forEach((w, wi) => {
        const r = wordPhones(tok.spoken.length === 1 && /^[A-Z]{2,5}$/.test(tok.display) ? tok.display : w);
        known = known && r.known;
        r.phones.forEach((p) => phones.push({ p, sub: wi }));
      });
      words.push({ text: tok.display, known, first: flat.length, punct: tok.punct });
      const isFunc = tok.spoken.length === 1 && FUNCTION_WORDS.has(tok.spoken[0].toLowerCase());
      phones.forEach((ph, i) => {
        const base = ph.p.replace(/\d/g, "");
        if (!PH[base]) return;
        const stress = /\d/.test(ph.p) ? Number(ph.p.slice(-1)) : -1;
        flat.push({ ph: base, stress, word: ti, func: isFunc, wordStart: i === 0 });
      });
      words[words.length - 1].last = flat.length - 1;
      const pz = /[.!?]/.test(tok.punct) ? 340 : /[,;:]/.test(tok.punct) ? 170 : 0;
      if (pz && ti < tokens.length - 1) flat.push({ ph: "PAU", stress: -1, word: -1, pause: pz, punct: tok.punct });
    });

    // Durations
    for (let i = 0; i < flat.length; i++) {
      const s = flat[i];
      const def = PH[s.ph];
      if (s.pause) { s.dur = s.pause / 1000 / Math.sqrt(rate); continue; }
      const next = flat[i + 1], prev = flat[i - 1];
      let k = 1;
      let finalSyll = false;
      {
        let j = i + 1, vowelAhead = false;
        while (j < flat.length && flat[j].ph !== "PAU" && flat[j].word === s.word) { if (PH[flat[j].ph].v) vowelAhead = true; j++; }
        finalSyll = !vowelAhead && (j >= flat.length || flat[j].ph === "PAU");
      }
      if (def.v) {
        if (s.stress === 0) k *= 0.62;
        else if (s.stress === 2) k *= 0.85;
        if (next && !PH[next.ph].v && !PH[next.ph].vd && (PH[next.ph].stop || PH[next.ph].fr)) k *= 0.82;
      } else {
        const consNeighbour = (prev && !PH[prev.ph].v && prev.ph !== "PAU") || (next && !PH[next.ph].v && next.ph !== "PAU");
        if (consNeighbour) k *= 0.85;
        if (s.wordStart) k *= 1.08;
      }
      if (s.func) k *= 0.8;
      if (finalSyll) k *= 1.35;
      s.dur = Math.max(def.min * 0.8, def.min + (def.d - def.min) * k) / 1000 / rate * 0.83;
      if (def.stop) s.dur = Math.max(s.dur, (def.vot || 0) / 1000 + 0.045);
    }

    // Pitch targets per phrase (relative multipliers)
    let a = 0;
    while (a < flat.length) {
      let b = a;
      while (b < flat.length && flat[b].ph !== "PAU") b++;
      const punct = b < flat.length ? flat[b].punct : (tokens.length ? tokens[tokens.length - 1].punct : ".");
      const vowels = [];
      for (let i = a; i < b; i++) if (PH[flat[i].ph].v) vowels.push(i);
      for (let i = a; i < b; i++) {
        const u = (i - a) / Math.max(1, b - a - 1);
        const s = flat[i];
        let m = 1.1 - 0.2 * u;
        if (s.stress === 1 && !s.func) m *= /!/.test(punct || "") ? 1.24 : 1.13;
        else if (s.stress === 2) m *= 1.04;
        s.pitch = m;
      }
      const lastV = vowels[vowels.length - 1];
      if (lastV !== undefined) {
        for (let i = lastV; i < b; i++) {
          const s = flat[i];
          if (/\?/.test(punct || "")) { s.pitch = 1.05; s.pitchEnd = 1.45; }
          else if (/[,;:]/.test(punct || "")) { s.pitch *= 0.98; s.pitchEnd = s.pitch * 1.08; }
          else { s.pitch = Math.min(s.pitch, 1.02); s.pitchEnd = 0.76; }
        }
      }
      a = b + 1;
    }
    return { segs: flat, words };
  }

  // ---- Synthesizer ----------------------------------------------------------------------
  function resCoef(f, bw, sr) {
    const c = -Math.exp(-2 * Math.PI * bw / sr);
    const b = 2 * Math.exp(-Math.PI * bw / sr) * Math.cos(2 * Math.PI * f / sr);
    return [1 - b - c, b, c];
  }
  function bandpass(f, bw, sr) {
    const w = 2 * Math.PI * Math.min(f, sr * 0.46) / sr;
    const alpha = Math.sin(w) / (2 * Math.max(0.3, f / bw));
    const a0 = 1 + alpha;
    return [alpha / a0, -alpha / a0, -2 * Math.cos(w) / a0, (1 - alpha) / a0];
  }

  /** Renders planned segments to PCM using a cascade (voiced/aspirated) + parallel (frication) Klatt model. */
  function synthSegments(segs, voice, opts = {}) {
    const sr = opts.sampleRate || TTS_SR;
    const hop = Math.round(sr * 0.005);
    const lead = 0.02, tail = 0.08;
    let t = lead;
    for (const s of segs) { s.start = t; t += s.dur; s.end = t; }
    const total = t + tail;
    const N = Math.ceil(total * sr);
    const nF = Math.ceil(N / hop) + 1;

    const fs = voice.formant * (opts.formant || 1);
    const F1 = new Float32Array(nF).fill(500 * fs), F2 = new Float32Array(nF).fill(1500 * fs), F3 = new Float32Array(nF).fill(2500 * fs);
    const AV = new Float32Array(nF), AH = new Float32Array(nF), NZ = new Float32Array(nF), F0 = new Float32Array(nF), OPEN = new Float32Array(nF);
    const FR = new Array(nF).fill(null), FA = new Float32Array(nF);

    const baseF0 = voice.f0 * Math.pow(2, (opts.pitch || 0) / 12);
    const fr = (sec) => Math.max(0, Math.min(nF - 1, Math.round(sec * sr / hop)));
    const whisper = !!(voice.whisper || opts.whisper);

    for (let i = 0; i < segs.length; i++) {
      const s = segs[i], d = PH[s.ph];
      const a = fr(s.start), b = fr(s.end);
      const next = segs[i + 1] ? PH[segs[i + 1].ph] : null;
      const prevSeg = segs[i - 1];
      let target = d.f.slice(), glide = d.g;
      if (d.velar) { // velars take their F2 locus from the neighbouring vowel
        const nb = next && next.v ? next : prevSeg && PH[prevSeg.ph].v ? PH[prevSeg.ph] : null;
        if (nb) target[1] = Math.max(1100, Math.min(2300, nb.f[1] * 1.12));
      }
      if (d.asp || d.sil) { // /h/ and pauses adopt the following articulation
        const nb = next && !next.sil ? next : prevSeg ? PH[prevSeg.ph] : null;
        if (nb) target = nb.f.slice();
      }
      for (let k = a; k < b; k++) {
        const u = (k - a) / Math.max(1, b - a - 1);
        const g = glide ? Math.max(0, Math.min(1, (u - 0.25) / 0.65)) : 0;
        F1[k] = (target[0] + (glide ? (glide[0] - target[0]) * g : 0)) * fs;
        F2[k] = (target[1] + (glide ? (glide[1] - target[1]) * g : 0)) * fs;
        F3[k] = (target[2] + (glide ? (glide[2] - target[2]) * g : 0)) * fs;
        const p0 = s.pitch || 1, p1 = s.pitchEnd ?? p0;
        F0[k] = baseF0 * (voice.mono ? 1 : p0 + (p1 - p0) * u);
        if (d.v) { AV[k] = s.stress === 0 ? 0.72 : 1; OPEN[k] = d.f[0] > 500 ? 1 : 0.6; }
        else if (d.son) AV[k] = d.av;
        else if (d.nas) { AV[k] = d.av; NZ[k] = 1; }
        else if (d.asp) AH[k] = 0.42;
        else if (d.fr) { FR[k] = d; FA[k] = Math.min(1, 0.35 + u * 3, 0.35 + (1 - u) * 3); AV[k] = d.vd ? 0.34 : 0; }
        else if (d.stop) {
          const tSec = (k - a) * hop / sr;
          const dur = s.end - s.start;
          if (d.aff) {
            const closure = dur * 0.38;
            if (tSec >= closure) { FR[k] = { noise: d.burst, byp: 0 }; FA[k] = Math.min(1, (tSec - closure) / 0.012 + 0.45, (dur - tSec) / 0.02 + 0.3); AV[k] = d.vd ? 0.22 : 0; }
            else AV[k] = d.vd ? 0.14 : 0;
          } else {
            const release = Math.max(0.025, dur - (d.vot || 0) / 1000 - 0.012);
            if (tSec < release) AV[k] = d.vd ? 0.16 : 0;
            else if (tSec < release + 0.014) { FR[k] = { noise: d.burst, byp: 0.02 }; FA[k] = tSec < release + 0.007 ? 1 : 0.6; }
            else if (d.vot) AH[k] = 0.36;
          }
        }
      }
    }

    // Coarticulation: smooth formant tracks (~±30 ms) and amplitudes (~±8 ms)
    const smooth = (arr, r, passes = 1) => {
      for (let p = 0; p < passes; p++) {
        const src = arr.slice();
        for (let i = 0; i < arr.length; i++) {
          let sum = 0, n = 0;
          for (let j = Math.max(0, i - r); j <= Math.min(arr.length - 1, i + r); j++) { sum += src[j]; n++; }
          arr[i] = sum / n;
        }
      }
    };
    smooth(F1, 3, 2); smooth(F2, 4, 2); smooth(F3, 4, 2);
    smooth(AV, 2); smooth(AH, 1); smooth(NZ, 2); smooth(OPEN, 3);
    let last = baseF0;
    for (let i = 0; i < nF; i++) { if (F0[i] > 0) last = F0[i]; else F0[i] = last; }
    smooth(F0, 7, 2);

    const out = new Float32Array(N);
    const rng = makeRng(opts.seed || 1234);
    const jitter = voice.jitter || 0.008;
    let phase = 0, jit = 1, shim = 1, tilt = 0;
    const tiltA = Math.exp(-2 * Math.PI * (voice.tilt * (opts.shout ? 1.8 : 1)) / sr);
    const st = []; for (let i = 0; i < 8; i++) st.push([0, 0]);
    const zs = [0, 0];
    const pst = []; for (let i = 0; i < 4; i++) pst.push([0, 0, 0, 0]);
    let coef = [], rnz = null, pc = [], cur = null;
    let prevN = 0, prevOut = 0, dc = 0;

    const fixed4 = resCoef(Math.min(3350 * fs, sr * 0.45), 260, sr);
    const fixed5 = resCoef(Math.min(4100 * fs, sr * 0.46), 320, sr);
    const nasP = resCoef(270, 100, sr);

    for (let n = 0; n < N; n++) {
      const k = Math.floor(n / hop), u = (n % hop) / hop, k1 = Math.min(nF - 1, k + 1);
      if (n % hop === 0) {
        const bw1 = 70 + 50 * NZ[k] + 60 * Math.min(1, AH[k] * 3);
        const gainNz = NZ[k];
        coef = [resCoef(F1[k], bw1, sr), resCoef(F2[k], 90 + 120 * NZ[k], sr), resCoef(F3[k], 140 + 100 * NZ[k], sr)];
        const zf = 270 + 200 * gainNz;
        const rc = resCoef(zf, 100, sr);
        rnz = [1 / rc[0], -rc[1] / rc[0], -rc[2] / rc[0]];
        cur = FR[k];
        if (cur) pc = cur.noise.map(([f, bw, g]) => [bandpass(f * Math.sqrt(fs), bw, sr), g]);
      }
      const av = AV[k] + (AV[k1] - AV[k]) * u;
      const ah = AH[k] + (AH[k1] - AH[k]) * u;
      const noise = rng() * 2 - 1;

      phase += (F0[k] * jit) / sr;
      if (phase >= 1) { phase -= 1; jit = 1 + (rng() - 0.5) * 2 * jitter; shim = 1 + (rng() - 0.5) * 0.08; }
      const oq = voice.oq;
      let pulse = 0;
      if (phase < oq) { const x = phase / oq; pulse = 2 * x - 3 * x * x; }
      tilt = pulse * (1 - tiltA) + tilt * tiltA;
      let src = tilt * 2.6 * shim;
      const openGate = phase < oq ? 1 : 0.45;
      const breath = (noise - prevN * 0.6);
      prevN = noise;
      if (whisper) src = breath * av * 0.16;
      else src = src * av + breath * voice.breath * 0.11 * av * openGate;
      src += breath * ah * 0.22;

      // nasal pole, nasal zero, then cascade F5..F1
      let x = src;
      let y = nasP[0] * x + nasP[1] * st[0][0] + nasP[2] * st[0][1];
      st[0][1] = st[0][0]; st[0][0] = y;
      x = y;
      y = rnz[0] * x + rnz[1] * zs[0] + rnz[2] * zs[1];
      zs[1] = zs[0]; zs[0] = x;
      x = y;
      const chain = [fixed5, fixed4, coef[2], coef[1], coef[0]];
      for (let c = 0; c < 5; c++) {
        const q = chain[c], m = st[c + 1];
        y = q[0] * x + q[1] * m[0] + q[2] * m[1];
        m[1] = m[0]; m[0] = y;
        x = y;
      }
      let sample = x * 0.5 * (1 + 0.15 * OPEN[k]);

      const fa = cur ? FA[k] : 0;
      if (cur) {
        let f = noise * cur.byp;
        for (let i = 0; i < pc.length; i++) {
          const [q, g] = pc[i], m = pst[i];
          const yy = q[0] * noise + q[1] * m[1] - q[2] * m[2] - q[3] * m[3];
          m[1] = m[0]; m[0] = noise; m[3] = m[2]; m[2] = yy;
          f += yy * g;
        }
        sample += f * fa * 0.38;
      }
      // DC blocker
      const o = sample - dc * 0.65 + 0.995 * prevOut;
      dc = sample; prevOut = o;
      out[n] = o;
    }

    // Loudness: scale by the RMS of audible frames, then soft-limit
    let sum = 0, cnt = 0;
    for (let i = 0; i < N; i++) { const v = out[i]; if (Math.abs(v) > 0.004) { sum += v * v; cnt++; } }
    const rms = Math.sqrt(sum / Math.max(1, cnt)) || 1;
    const target = (opts.shout ? 0.22 : whisper ? 0.075 : 0.15) * (opts.volume ?? 1);
    const g = target / rms;
    for (let i = 0; i < N; i++) {
      let v = out[i] * g;
      const m = Math.abs(v);
      if (m > 0.7) v = Math.sign(v) * (0.7 + 0.28 * Math.tanh((m - 0.7) / 0.28));
      out[i] = v;
    }
    return { samples: out, sampleRate: sr, duration: N / sr };
  }

  const EFFECT_TAGS = Object.freeze(["laugh", "chuckle", "sigh", "gasp", "cough", "pause", "whisper", "shout"]);
  const STYLE_TAGS = new Set(["whisper", "shout"]);

  /** Non-verbal effects built from the same voice as the speech. */
  function synthEffect(tag, voice = TTS_VOICES.adam, opts = {}) {
    const sr = opts.sampleRate || TTS_SR;
    const seg = (ph, dur, pitch = 1, pitchEnd = pitch, stress = 1) => ({ ph, dur, pitch, pitchEnd, stress });
    let segs = [];
    let volume = 0.85;
    if (tag === "pause") return { samples: new Float32Array(Math.round(0.45 * sr)), sampleRate: sr, duration: 0.45, segs: [] };
    if (tag === "laugh" || tag === "chuckle") {
      const n = tag === "laugh" ? 4 : 3;
      const base = tag === "laugh" ? 1.55 : 1.1;
      for (let i = 0; i < n; i++) {
        segs.push(seg("HH", 0.055), seg("AH", 0.085, base - i * 0.11, base - i * 0.11 - 0.18), seg("PAU", 0.03));
      }
      if (tag === "chuckle") volume = 0.6;
    } else if (tag === "sigh") {
      segs = [seg("HH", 0.16), seg("AH", 0.38, 1.05, 0.7, 0), seg("HH", 0.14)];
      volume = 0.5;
      voice = { ...voice, breath: 0.9 };
    } else if (tag === "gasp") {
      segs = [seg("HH", 0.08), seg("HH", 0.2)];
      segs[0].stress = segs[1].stress = 0;
      segs.splice(1, 0, seg("AE", 0.06, 1.3, 1.7));
      volume = 0.55;
      voice = { ...voice, breath: 1.2 };
    } else if (tag === "cough") {
      segs = [seg("K", 0.07), seg("AH", 0.08, 0.95, 0.7), seg("HH", 0.06), seg("PAU", 0.05), seg("K", 0.06), seg("AH", 0.07, 0.9, 0.65), seg("HH", 0.07)];
      voice = { ...voice, breath: 0.8 };
    } else if (tag === "whisper") segs = [seg("HH", 0.22)];
    else if (tag === "shout") { segs = [seg("HH", 0.05), seg("EY", 0.3, 1.6, 1.3)]; volume = 1.3; }
    else return { samples: new Float32Array(0), sampleRate: sr, duration: 0, segs: [] };
    const r = synthSegments(segs, voice, { sampleRate: sr, volume, seed: 99, pitch: opts.pitch, formant: opts.formant });
    return { ...r, segs };
  }

  /**
   * Speaks a full dialogue line including <effect> tags.
   * Returns { samples, sampleRate, duration, phones:[{ph,start,end,word}], words:[{text,start,end,known}], effects:[{tag,start,end}] }
   */
  function synthesizeLine(rawText, voiceKey = "adam", opts = {}) {
    const voice = TTS_VOICES[voiceKey] || TTS_VOICES.adam;
    const sr = opts.sampleRate || TTS_SR;
    const parts = String(rawText || "").split(/(<[a-zA-Z]+>)/).filter((p) => p.trim());
    const chunks = [], phones = [], words = [], effects = [];
    let t = 0, style = null;
    for (const part of parts) {
      const m = part.match(/^<([a-zA-Z]+)>$/);
      if (m) {
        const tag = m[1].toLowerCase();
        if (STYLE_TAGS.has(tag)) { style = tag; continue; }
        if (opts.skipEffects) continue;
        const e = synthEffect(tag, voice, { sampleRate: sr, pitch: opts.pitch, formant: opts.formant });
        if (!e.duration) continue;
        chunks.push({ at: t, samples: e.samples });
        effects.push({ tag, start: t, end: t + e.duration });
        for (const s of e.segs) if (s.ph !== "PAU") phones.push({ ph: s.ph, start: t + s.start, end: t + s.end, word: -1 });
        t += e.duration;
        continue;
      }
      const plan = planUtterance(part, voice, opts);
      if (!plan.segs.length) continue;
      const r = synthSegments(plan.segs, voice, {
        sampleRate: sr, pitch: (opts.pitch || 0) + (style === "shout" ? 4 : 0), formant: opts.formant,
        whisper: style === "whisper", shout: style === "shout", seed: 7 + words.length
      });
      chunks.push({ at: t, samples: r.samples });
      const offset = words.length;
      for (const s of plan.segs) if (s.ph !== "PAU") phones.push({ ph: s.ph, stress: s.stress, start: t + s.start, end: t + s.end, word: s.word + offset });
      for (const w of plan.words) {
        const a = plan.segs[w.first], b = plan.segs[w.last];
        if (a && b) words.push({ text: w.text + w.punct, known: w.known, start: t + a.start, end: t + b.end });
        else words.push({ text: w.text + w.punct, known: w.known, start: t, end: t });
      }
      t += r.duration;
    }
    const samples = new Float32Array(Math.max(1, Math.ceil(t * sr)));
    for (const c of chunks) {
      const at = Math.round(c.at * sr);
      for (let i = 0; i < c.samples.length && at + i < samples.length; i++) samples[at + i] += c.samples[i];
    }
    return { samples, sampleRate: sr, duration: samples.length / sr, phones, words, effects };
  }
