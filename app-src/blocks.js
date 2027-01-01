  // @BM-21: PHRASE & WORD EDITING ON THE TIMELINE (move, scale, reorder; Edit tool)
  // Audio is never re-timed here: only the lines, words, mouth shapes and blink marks move.
  const MIN_WORD = 0.05, MIN_LINE = 0.15;
  const r4 = (v) => Number(v.toFixed(4));
  const wordsOf = (s) => (s.phrases || []).flatMap((p) => p.words || []);
  const mapSpan = (sp, t) => sp.to[0] + (clamp(t, sp.from[0], sp.from[1]) - sp.from[0]) * (sp.to[1] - sp.to[0]) / Math.max(0.001, sp.from[1] - sp.from[0]);

  function findBlock(kind, id) {
    for (const s of STATE.sentences) for (const p of s.phrases || []) {
      if (kind === "phrase" && p.id === id) return { s, item: p };
      if (kind === "word") for (const w of p.words || []) if (w.id === id) return { s, item: w };
    }
    return null;
  }

  const takeBase = () => ({
    sentences: structuredClone(STATE.sentences), blinks: structuredClone(STATE.manualBlinks),
    visemes: new Map(STATE.characters.map((c) => [c.id, c.visemes.map((v) => ({ ...v }))]))
  });
  function restoreBase(base) {
    STATE.sentences = structuredClone(base.sentences);
    STATE.manualBlinks = structuredClone(base.blinks);
    STATE.characters.forEach((c) => { c.visemes = base.visemes.get(c.id).map((v) => ({ ...v })); });
  }

  /** Carries one character's shapes and blink marks along with the intervals that moved. */
  function remapShapes(charId, spans) {
    const char = STATE.characters.find((c) => c.id === charId);
    if (!char || !spans.length) return;
    const at = (t) => spans.find((sp) => t >= sp.from[0] - 1e-4 && t < sp.from[1] - 1e-4);
    const inTarget = (t) => spans.some((sp) => t >= sp.to[0] && t < sp.to[1]);
    const kept = [], moved = [];
    for (const seg of char.visemes) {
      if (seg.visemeId === 0 && !seg.word) continue; // rests are rebuilt when tiling
      const mid = (seg.start + seg.end) / 2, sp = at(mid);
      if (sp) moved.push({ ...seg, start: r4(mapSpan(sp, seg.start)), end: r4(mapSpan(sp, seg.end)) });
      else if (!inTarget(mid)) kept.push({ ...seg });
    }
    for (const b of STATE.manualBlinks) {
      if (b.charId !== charId) continue;
      const sp = at(b.time);
      if (sp) b.time = r4(mapSpan(sp, b.time));
    }
    tileVisemes(char, kept.concat(moved), STATE.duration);
  }

  /** Puts lines of one character at new [start, end] positions, with their words and shapes. */
  function placeLines(charId, positions) {
    const spans = [];
    for (const s of STATE.sentences) {
      const to = positions.get(s.id);
      if (!to || (Math.abs(to[0] - s.start) < 1e-4 && Math.abs(to[1] - s.end) < 1e-4)) continue;
      const sp = { from: [s.start, s.end], to };
      spans.push(sp);
      for (const p of s.phrases || []) {
        p.start = r4(mapSpan(sp, p.start)); p.end = r4(mapSpan(sp, p.end));
        for (const w of p.words || []) { w.start = r4(mapSpan(sp, w.start)); w.end = r4(mapSpan(sp, w.end)); }
      }
      s.start = r4(to[0]); s.end = r4(to[1]);
    }
    remapShapes(charId, spans);
  }

  /** Gives every phrase of a line its own line, so one phrase can move alone. Shapes stay put. */
  function splitLine(s) {
    if ((s.phrases || []).length < 2) return false;
    const T = timingFor(s), k = (s.end - s.start) / T.dur;
    const abs = (x) => s.start + x * k;
    const texts = s.text.split(/(?<=[,;:.!?])\s+/);
    let offset = 0;
    const parts = s.phrases.map((p, i) => {
      const n = (p.words || []).length, first = offset;
      offset += n;
      const text = texts.length === s.phrases.length ? texts[i] : p.text;
      const rel = (x) => r4(Math.max(0, abs(x) - p.start));
      const inside = (ph) => ph.word < 0 ? abs(ph.start) >= p.start - 1e-3 && abs(ph.start) < p.end : ph.word >= first && ph.word < first + n;
      const timing = {
        text, dur: Math.max(0.05, p.end - p.start),
        words: T.words.slice(first, first + n).map((w) => ({ ...w, start: rel(w.start), end: rel(w.end) })),
        phones: T.phones.filter(inside).map((ph) => ({ ...ph, word: ph.word < 0 ? -1 : ph.word - first, start: rel(ph.start), end: rel(ph.end) }))
      };
      return { id: i ? uid("s") : s.id, charId: s.charId, start: p.start, end: p.end, text, timing, phrases: [p] };
    });
    STATE.sentences.splice(STATE.sentences.indexOf(s), 1, ...parts);
    TAKES.delete(s.id); // a recorded take covers the whole old line
    return true;
  }

  const lineLimits = (s) => {
    const others = STATE.sentences.filter((x) => x.charId === s.charId && x !== s);
    const mid = (s.start + s.end) / 2;
    return {
      lo: Math.max(0, ...others.filter((x) => (x.start + x.end) / 2 < mid).map((x) => x.end)),
      hi: Math.min(STATE.duration, ...others.filter((x) => (x.start + x.end) / 2 >= mid).map((x) => x.start))
    };
  };

  const WORD_TOKEN = /<[^>]*>|[^\s<]+/g;
  const splitPunct = (t) => { const m = String(t).match(/^(.*?)([,;:.!?…]*)$/); return [m[1], m[2]]; };
  /** Reorders the words of a line in its text, leaving punctuation and <tags> where they were. */
  function permuteText(text, order) {
    const tokens = [...text.matchAll(WORD_TOKEN)].filter((m) => m[0][0] !== "<" && /[\p{L}\p{N}]/u.test(m[0]));
    if (tokens.length !== order.length) return null; // numbers and symbols can be spoken as several words
    let out = "", from = 0;
    tokens.forEach((m, i) => {
      out += text.slice(from, m.index) + splitPunct(tokens[order[i]][0])[0] + splitPunct(m[0])[1];
      from = m.index + m[0].length;
    });
    return out + text.slice(from);
  }

  /** Writes hand-placed word positions into the line's timing, so re-aligning keeps them. */
  function retimeLine(s, T, order) {
    const cur = wordsOf(s), dur = s.end - s.start;
    const phones = [];
    const words = cur.map((w, i) => {
      const src = T.words[order[i]], start = w.start - s.start, end = w.end - s.start;
      const scale = (end - start) / Math.max(0.001, src.end - src.start);
      for (const ph of T.phones) {
        if (ph.word === order[i]) phones.push({ ...ph, word: i, start: r4(start + (ph.start - src.start) * scale), end: r4(start + (ph.end - src.start) * scale) });
      }
      return { ...src, text: splitPunct(src.text)[0] + splitPunct(T.words[i].text)[1], start: r4(start), end: r4(end) };
    });
    for (const ph of T.phones) if (ph.word < 0) phones.push({ ...ph, start: r4(ph.start * dur / T.dur), end: r4(ph.end * dur / T.dur) });
    phones.sort((a, b) => a.start - b.start);
    s.timing = { text: s.text, dur, words, phones };
  }

  /** Moves or resizes one word by dt seconds. Dragged past a neighbour, it changes places with it. */
  function dragWord(id, zone, dt) {
    const hit = findBlock("word", id);
    if (!hit) return;
    const { s } = hit, words = wordsOf(s), i = words.indexOf(hit.item);
    const T = timingFor(s);
    if (T.words.length !== words.length) return;
    const before = words.map((w) => [w.start, w.end]);
    const limits = lineLimits(s);
    let order = words.map((_, n) => n);
    const [a, b] = before[i], len = b - a;
    let j = i;
    if (zone === "body") {
      const centre = a + dt + len / 2;
      while (j < words.length - 1 && centre > (before[j + 1][0] + before[j + 1][1]) / 2) j++;
      while (j > 0 && centre < (before[j - 1][0] + before[j - 1][1]) / 2) j--;
    }
    if (j !== i) {
      order.splice(i, 1);
      order.splice(j, 0, i);
      const text = permuteText(s.text, order);
      if (text === null) { order = words.map((_, n) => n); j = i; }
      else {
        // Re-lay the affected words over the same span, keeping each word's length and the gaps
        const lo = Math.min(i, j), hi = Math.max(i, j);
        let cursor = before[lo][0];
        const slots = [];
        for (let n = lo; n <= hi; n++) {
          const src = order[n], size = before[src][1] - before[src][0];
          slots.push([cursor, cursor + size]);
          cursor += size + (n < hi ? before[n + 1][0] - before[n][1] : 0);
        }
        const moved = order.map((src, n) => ({ ...words[src], start: n >= lo && n <= hi ? r4(slots[n - lo][0]) : before[n][0], end: n >= lo && n <= hi ? r4(slots[n - lo][1]) : before[n][1] }));
        let n = 0;
        for (const p of s.phrases) p.words = p.words.map(() => moved[n++]);
        s.text = text;
      }
    }
    if (j === i) {
      const w = words[i];
      const lo = i ? before[i - 1][1] : Math.min(a, limits.lo);
      const hi = i < words.length - 1 ? before[i + 1][0] : Math.max(b, limits.hi);
      if (zone === "body") { w.start = r4(clamp(a + dt, lo, Math.max(lo, hi - len))); w.end = r4(w.start + len); }
      else if (zone === "start") w.start = r4(clamp(a + dt, lo, b - MIN_WORD));
      else w.end = r4(clamp(b + dt, a + MIN_WORD, hi));
    }
    const now = wordsOf(s);
    const spans = order.map((src, n) => ({ from: before[src], to: [now[n].start, now[n].end] }))
      .filter((sp) => Math.abs(sp.from[0] - sp.to[0]) > 1e-4 || Math.abs(sp.from[1] - sp.to[1]) > 1e-4);
    s.start = r4(Math.min(s.start, now[0].start));
    s.end = r4(Math.max(s.end, now[now.length - 1].end));
    for (const p of s.phrases) {
      if (!p.words?.length) continue;
      p.start = p.words[0].start; p.end = p.words[p.words.length - 1].end;
      p.text = p.words.map((w) => w.text).join(" ");
    }
    retimeLine(s, T, order);
    remapShapes(s.charId, spans);
  }

  /** Moves or scales a phrase (its own line by now) by dt seconds. */
  function dragPhrase(id, zone, dt) {
    const hit = findBlock("phrase", id);
    if (!hit) return;
    const { s } = hit, len = s.end - s.start, { lo, hi } = lineLimits(s);
    let start = s.start, end = s.end;
    if (zone === "body") { start = clamp(s.start + dt, 0, Math.max(0, STATE.duration - len)); end = start + len; }
    else if (zone === "start") start = clamp(s.start + dt, lo, s.end - MIN_LINE);
    else end = clamp(s.end + dt, s.start + MIN_LINE, Math.max(s.start + MIN_LINE, hi));
    placeLines(s.charId, new Map([[s.id, [start, end]]]));
  }

  /** After a phrase is dropped on another one: order by where each sits, then push apart. */
  function settleLines(charId) {
    const lines = STATE.sentences.filter((s) => s.charId === charId).sort((a, b) => (a.start + a.end) - (b.start + b.end));
    const pos = lines.map((s) => ({ id: s.id, start: s.start, len: s.end - s.start }));
    let prev = 0;
    for (const p of pos) { p.start = Math.max(p.start, prev); prev = p.start + p.len; }
    const total = pos.reduce((n, p) => n + p.len, 0);
    if (prev > STATE.duration + 1e-3) {
      if (total > STATE.duration) extendDuration(total);
      let next = STATE.duration;
      for (let i = pos.length - 1; i >= 0; i--) { pos[i].start = Math.min(pos[i].start, next - pos[i].len); next = pos[i].start; }
    }
    placeLines(charId, new Map(pos.map((p) => [p.id, [Math.max(0, p.start), Math.max(0, p.start) + p.len]])));
  }

  // ---- Gesture glue ----
  /** Which part of a phrase or word block was grabbed. Edge zones are 28px wide on touch. */
  function blockZone(item, x, coarse) {
    const x0 = timeToX(item.start), x1 = timeToX(item.end);
    const grab = Math.min(coarse ? 14 : 8, Math.max(3, (x1 - x0) / 3));
    return x - x0 <= grab ? "start" : x1 - x <= grab ? "end" : "body";
  }
  const beginBlockDrag = (kind, item, x, coarse) => ({ kind, id: item.id, zone: blockZone(item, x, coarse), x0: x, started: false });

  function moveBlockDrag(d, x) {
    const dx = x - d.x0;
    if (!d.started) {
      if (Math.abs(dx) < 6) return;
      d.started = true;
      d.pre = takeBase();
      d.entry = takeEntry();
      pushHistory(d.entry);
      const hit = findBlock(d.kind, d.id);
      if (hit && d.kind === "phrase" && splitLine(hit.s)) makeToast("The line was split so this phrase can move on its own. Undo joins it again.");
      d.base = takeBase();
    }
    restoreBase(d.base);
    let dt = dx / STATE.timelineZoom;
    if (STATE.snap) dt = Math.round(dt * STATE.fps) / STATE.fps;
    (d.kind === "word" ? dragWord : dragPhrase)(d.id, d.zone, dt);
    refreshBlockSelection(d);
  }

  function refreshBlockSelection(d) {
    const hit = findBlock(d.kind, d.id);
    if (!hit) return;
    STATE.selectionRange = { kind: d.kind, charId: hit.s.charId, id: d.id, start: hit.item.start, end: hit.item.end, label: hit.item.text.slice(0, 18) };
    updateSelectionUI();
  }

  function endBlockDrag(d, cancelled) {
    if (!d?.started) return;
    if (cancelled) {
      restoreBase(d.pre);
      if (STATE.history[STATE.history.length - 1] === d.entry) STATE.history.pop();
    } else {
      const hit = findBlock(d.kind, d.id);
      if (hit && d.kind === "phrase") settleLines(hit.s.charId);
      STATE.sentences.sort((a, b) => a.start - b.start);
      refreshBlockSelection(d);
    }
    collectUnknownWords();
    STATE.selectedSegment = null;
    syncAllUI();
  }
