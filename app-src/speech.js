  // @BM-03: ALIGNER. Shares the speech engine's phoneme timings with the mouth shapes.
  const PHONE_VISEME = {
    AA: [1], AE: [1], AH: [1], AY: [1, 2], AW: [1, 4], EH: [2], ER: [2], EY: [2], IH: [2], IY: [2],
    AO: [3], OW: [3, 4], OY: [3, 2], UH: [4], UW: [4], W: [5], F: [6], V: [6],
    L: [7], D: [7], N: [7], T: [7], TH: [7], DH: [7], M: [8], B: [8], P: [8],
    K: [9], G: [9], S: [9], Z: [9], SH: [9], ZH: [9], CH: [9], JH: [9], R: [9], NG: [9], Y: [9]
  };

  const TAG_RE = /<([a-zA-Z]+)>/g;
  const stripTags = (t) => String(t || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  /** Keeps <tags> in the text (they belong to the line) and lists where they sit. */
  function extractEffectsAndCleanText(raw) {
    const text = String(raw || "").replace(/\s+/g, " ").trim();
    const effects = [...text.matchAll(TAG_RE)].map((m) => ({ tag: m[1].toLowerCase(), ratio: clamp(m.index / Math.max(1, text.length), 0, 1) }));
    return { cleanText: text, effects };
  }

  const customEntry = (word) => {
    const e = STATE.customWordLexicon[word];
    if (!e) return null;
    return Array.isArray(e) ? { v: e, say: "" } : e;
  };
  /** "puppa guy oh" -> ARPAbet, so a user can respell a name for the built-in voice. */
  const sayToPhones = (say) => normalizeText(say).flatMap((t) => t.spoken).flatMap((w) => wordPhones(w).phones).join(" ");
  function refreshCustomPronunciations() {
    LEXICON.custom = {};
    for (const [word, raw] of Object.entries(STATE.customWordLexicon)) {
      if (!Array.isArray(raw) && raw.say) LEXICON.custom[word] = sayToPhones(raw.say);
    }
  }
  const wordKey = (w) => String(w).toLowerCase().replace(/[^a-z']/g, "");

  function visemesForWord(word) {
    const custom = customEntry(wordKey(word));
    if (custom?.v?.length) return custom.v.slice();
    const out = [];
    for (const p of wordPhones(word).phones) {
      for (const v of PHONE_VISEME[p.replace(/\d/g, "")] || []) if (out[out.length - 1] !== v) out.push(v);
    }
    return out;
  }

  /** Phone and word timings from the speech engine's duration model, without rendering audio. */
  function estimateTiming(text, voiceKey = "adam", opts = {}) {
    const voice = TTS_VOICES[voiceKey] || TTS_VOICES.adam;
    const phones = [], words = [];
    let t = 0;
    for (const part of String(text || "").split(/(<[a-zA-Z]+>)/).filter((p) => p.trim())) {
      const m = part.match(/^<([a-zA-Z]+)>$/);
      if (m) {
        const tag = m[1].toLowerCase();
        if (STYLE_TAGS.has(tag)) continue;
        const e = synthEffect(tag, voice);
        for (const s of e.segs) if (s.ph !== "PAU") phones.push({ ph: s.ph, start: t + s.start, end: t + s.end, word: -1 });
        t += e.duration;
        continue;
      }
      const plan = planUtterance(part, voice, opts);
      const offset = words.length, at = [];
      for (const s of plan.segs) {
        at.push(t);
        if (s.ph !== "PAU") phones.push({ ph: s.ph, stress: s.stress, start: t, end: t + s.dur, word: s.word + offset });
        t += s.dur;
      }
      for (const w of plan.words) {
        const a = at[w.first] ?? t;
        const b = w.last >= w.first ? (at[w.last] ?? t) + (plan.segs[w.last]?.dur || 0) : a;
        words.push({ text: w.text + w.punct, known: w.known, start: a, end: b });
      }
    }
    return { text, dur: Math.max(0.1, t), phones, words };
  }

  const timingFor = (s) => {
    if (s.timing && s.timing.text === s.text) return s.timing;
    const char = STATE.characters.find((c) => c.id === s.charId);
    return estimateTiming(s.text, char?.voice?.preset);
  };

  /** Turns one cue's timing into viseme segments, words and phrases inside [s.start, s.end]. */
  function placeCue(s) {
    const T = timingFor(s);
    const k = (s.end - s.start) / T.dur;
    const at = (x) => Number((s.start + x * k).toFixed(4));
    const segs = [], words = [];
    const push = (start, end, visemeId, intensity, word) => {
      if (end - start <= 0.001) return;
      const last = segs[segs.length - 1];
      if (last && last.visemeId === visemeId && last.word === word && start - last.end < 0.02) { last.end = end; return; }
      segs.push({ id: uid("v"), start, end, visemeId, intensity, word });
    };
    T.words.forEach((w, wi) => {
      const clean = w.text.replace(/[^\p{L}\p{N}'-]/gu, "") || w.text;
      const key = wordKey(clean);
      const custom = customEntry(key);
      words.push({ id: uid("w"), start: at(w.start), end: at(w.end), text: clean, raw: w.text, unknown: !w.known && !custom });
      if (custom?.v?.length) {
        const step = (w.end - w.start) / custom.v.length;
        custom.v.forEach((v, i) => push(at(w.start + i * step), at(w.start + (i + 1) * step), v, 1, clean));
        return;
      }
      T.phones.filter((p) => p.word === wi).forEach((p) => emitPhone(p, clean));
    });
    function emitPhone(p, word) {
      let ids = PHONE_VISEME[p.ph];
      if (p.ph === "HH") {
        const next = T.phones[T.phones.indexOf(p) + 1];
        ids = [(PHONE_VISEME[next?.ph] || [9])[0]];
      }
      if (!ids) return;
      const vowel = ids[0] >= 1 && ids[0] <= 4;
      const intensity = !vowel ? 1 : p.stress === 1 ? 1.2 : p.stress === 0 ? 0.8 : 1;
      if (ids.length === 1) push(at(p.start), at(p.end), ids[0], intensity, word);
      else {
        const mid = p.start + (p.end - p.start) * 0.6; // diphthong: glide to a second shape
        push(at(p.start), at(mid), ids[0], intensity, word);
        push(at(mid), at(p.end), ids[1], 0.8, word);
      }
    }
    T.phones.filter((p) => p.word < 0).forEach((p) => emitPhone(p, ""));
    segs.sort((a, b) => a.start - b.start);

    const phrases = [];
    let group = [];
    const flush = () => {
      if (!group.length) return;
      phrases.push({ id: uid("p"), start: group[0].start, end: group[group.length - 1].end, text: group.map((w) => w.raw).join(" "), words: group.map(({ raw, ...w }) => w) });
      group = [];
    };
    for (const w of words) { group.push(w); if (/[,;:.!?]$/.test(w.raw)) flush(); }
    flush();
    s.phrases = phrases;
    return segs;
  }

  function collectUnknownWords() {
    const map = new Map();
    for (const s of STATE.sentences) for (const p of s.phrases || []) for (const w of p.words || []) {
      if (!w.unknown) continue;
      const key = wordKey(w.text);
      if (key.length < 2) continue;
      const item = map.get(key) || { word: key, guess: visemesForWord(key), count: 0 };
      item.count++;
      map.set(key, item);
    }
    STATE.unrecognizedWords = [...map.values()].sort((a, b) => b.count - a.count);
  }

  /** Aligns cues into contiguous visemes per character. */
  /** Lays a character's shapes end to end, filling every gap with rest. */
  function tileVisemes(char, segs, dur) {
    const tiled = [];
    let cursor = 0;
    for (const seg of segs.sort((a, b) => a.start - b.start)) {
      if (seg.start - cursor > 0.03) tiled.push({ id: uid("v"), start: cursor, end: seg.start, visemeId: 0, intensity: 1, word: "" });
      const start = Math.max(cursor, Math.min(seg.start, cursor + 0.03));
      if (seg.end > start + 0.008) { tiled.push({ ...seg, start: Math.max(cursor, seg.start - cursor > 0.03 ? seg.start : cursor) }); cursor = seg.end; }
    }
    if (dur - cursor > 0.02) tiled.push({ id: uid("v"), start: cursor, end: dur, visemeId: 0, intensity: 1, word: "" });
    char.visemes = tiled;
    normalizeCharacterVisemes(char);
  }

  function alignSentencesToTimeline() {
    const dur = Math.max(1, STATE.duration);
    const byChar = new Map(STATE.characters.map((c) => [c.id, []]));
    STATE.sentences.sort((a, b) => a.start - b.start);
    for (const s of STATE.sentences) {
      if (!byChar.has(s.charId)) continue;
      s.start = Number(clamp(s.start, 0, dur - 0.1).toFixed(4));
      s.end = Number(clamp(s.end, s.start + 0.1, dur).toFixed(4));
      byChar.get(s.charId).push(...placeCue(s));
    }
    for (const char of STATE.characters) tileVisemes(char, byChar.get(char.id), dur);
    collectUnknownWords();
    STATE.selectedSegment = null;
  }

  /** Mouth shapes from loudness alone, for audio with no script. */
  function visemesFromLoudness(buffer, char) {
    const data = AUDIO_ENGINE.mono(buffer), sr = buffer.sampleRate;
    const step = 2 / STATE.fps;
    const rms = [];
    for (let t = 0; t < STATE.duration; t += step) {
      let sum = 0, n = 0;
      for (let i = Math.floor(t * sr); i < Math.min(data.length, (t + step) * sr); i++) { sum += data[i] * data[i]; n++; }
      rms.push(n ? Math.sqrt(sum / n) : 0);
    }
    const top = rms.slice().sort((a, b) => a - b)[Math.floor(rms.length * 0.95)] || 1;
    let cycle = 0, wasQuiet = true;
    char.visemes = rms.map((v, i) => {
      const level = v / top;
      let visemeId = 0;
      if (level > 0.12 && top > 0.004) {
        if (wasQuiet || level < 0.35) cycle++;
        visemeId = level < 0.35 ? [9, 7, 8][cycle % 3] : level < 0.65 ? [2, 4, 2, 9][cycle % 4] : [1, 3, 1, 1][cycle % 4];
      }
      wasQuiet = visemeId === 0;
      return { id: uid("v"), start: i * step, end: (i + 1) * step, visemeId, intensity: quantizeIntensity(0.6 + level * 0.6), word: "" };
    }).reduce((out, seg) => {
      const last = out[out.length - 1];
      if (last && last.visemeId === seg.visemeId) last.end = seg.end; else out.push(seg);
      return out;
    }, []);
    normalizeCharacterVisemes(char);
  }

  /** Fits the script (or bare loudness) to the loaded audio. */
  function realignActiveAudio(keepScript = true) {
    const buf = AUDIO_ENGINE.buffer;
    const data = AUDIO_ENGINE.mono(buf);
    const regions = detectSpeechRegions(data, buf.sampleRate);
    if (!regions.length) regions.push([0.1, Math.max(0.6, STATE.duration - 0.1)]);
    const n = STATE.sentences.length;
    if (keepScript && n) {
      STATE.sentences.sort((a, b) => a.start - b.start);
      STATE.sentences.forEach((s) => delete s.timing);
      if (regions.length >= n) {
        // Split at the n-1 longest pauses
        const cuts = regions.slice(1).map((r, i) => ({ i: i + 1, gap: r[0] - regions[i][1] })).sort((a, b) => b.gap - a.gap).slice(0, n - 1).map((c) => c.i).sort((a, b) => a - b);
        const bounds = [0, ...cuts, regions.length];
        STATE.sentences.forEach((s, i) => { s.start = regions[bounds[i]][0]; s.end = regions[bounds[i + 1] - 1][1]; });
      } else {
        // Share the detected speech time between lines by their expected length
        const weights = STATE.sentences.map((s) => timingFor(s).dur);
        const total = weights.reduce((a, b) => a + b, 0);
        const speech = regions.reduce((a, [x, y]) => a + y - x, 0);
        const toReal = (u) => {
          for (const [a, b] of regions) { if (u <= b - a) return a + u; u -= b - a; }
          return regions[regions.length - 1][1];
        };
        let used = 0;
        STATE.sentences.forEach((s, i) => {
          s.start = toReal(used + 0.001);
          used += (weights[i] / total) * speech;
          s.end = toReal(used);
        });
      }
      alignSentencesToTimeline();
    } else {
      STATE.sentences = [];
      STATE.characters.forEach((c) => { c.visemes = []; normalizeCharacterVisemes(c); });
      visemesFromLoudness(buf, getActiveCharacter());
      STATE.unrecognizedWords = [];
    }
    fitTimelineToView();
    syncAllUI();
  }

  /** Replaces the script with transcribed lines and lip-syncs them. */
  function applyTranscript(lines) {
    if (blockedByLock()) return;
    pushHistory();
    STATE.sentences = lines.map((l) => ({ id: uid("s"), charId: STATE.activeCharacterId, start: l.start, end: l.end, text: l.text, phrases: [] }));
    alignSentencesToTimeline();
    syncAllUI();
  }
