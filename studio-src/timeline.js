// @AS-05: TIMELINE DRAWING AND TOUCH-FIRST GESTURES
const RULER = 30, CUE_H = 34, HEAD = RULER + CUE_H;
let cv, g2, cssW = 0, cssH = 0, needsDraw = true;
const redraw = () => { needsDraw = true; };
const xOf = (t) => t * S.pps - S.scrollX;
const tOf = (x) => Math.max(0, (x + S.scrollX) / S.pps);
const rowY = (i) => HEAD + i * S.rowH - S.scrollY;
const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, "0")}`; };

function peaksOf(src) {
  if (!src.peaks) {
    const d = src.data[0], e = src.data[1], step = 256, out = new Float32Array(Math.ceil(d.length / step));
    for (let i = 0; i < d.length; i++) { const a = Math.max(Math.abs(d[i]), e ? Math.abs(e[i]) : 0), k = (i / step) | 0; if (a > out[k]) out[k] = a; }
    src.peaks = out;
  }
  return src.peaks;
}

function draw() {
  const dpr = window.devicePixelRatio || 1;
  g2.setTransform(dpr, 0, 0, dpr, 0, 0);
  g2.clearRect(0, 0, cssW, cssH);
  g2.font = "11px 'Inter Variable', sans-serif";
  g2.textBaseline = "middle";
  S.tracks.forEach((t, i) => {
    const y = rowY(i);
    if (y > cssH || y + S.rowH < HEAD) return;
    g2.fillStyle = t.id === S.trackId ? "#171c27" : "#12151c";
    g2.fillRect(0, y, cssW, S.rowH - 1);
    for (const c of t.clips) {
      const x = xOf(c.start), w = c.len * S.pps;
      if (x > cssW || x + w < 0) continue;
      const sel = c.id === S.clipId, mid = y + S.rowH / 2;
      g2.fillStyle = sel ? "#3a3020" : "#202a3a";
      g2.fillRect(x, y + 3, Math.max(1, w), S.rowH - 7);
      if (S.spectro) drawSpectrogram(c, x, y + 3, S.rowH - 7);
      const src = SOURCES.get(c.src), pk = peaksOf(src), k = dbToGain(c.gain + t.gain);
      g2.fillStyle = sel ? "#ffa53d" : t.mute ? "#4b5365" : "#4cc6b4";
      for (let px = Math.max(0, Math.floor(x)); !S.spectro && px < Math.min(cssW, x + w); px++) {
        const a = (c.off + (px - x) / S.pps) * S.sr / 256, b = a + S.sr / 256 / S.pps;
        let p = 0;
        for (let j = Math.floor(a); j <= b && j < pk.length; j++) if (pk[j] > p) p = pk[j];
        const h = Math.min(1, p * k * fadeGain(c, (px - x) / S.pps)) * (S.rowH / 2 - 9);
        g2.fillRect(px, mid - h, 1, Math.max(1, h * 2));
      }
      g2.strokeStyle = "rgba(255,255,255,.55)";
      g2.beginPath();
      if (c.fadeIn > 0) { g2.moveTo(x, y + S.rowH - 4); g2.lineTo(x + c.fadeIn * S.pps, y + 3); }
      if (c.fadeOut > 0) { g2.moveTo(x + w - c.fadeOut * S.pps, y + 3); g2.lineTo(x + w, y + S.rowH - 4); }
      g2.stroke();
      g2.strokeStyle = sel ? "#ffa53d" : "#3a4459";
      g2.lineWidth = sel ? 2 : 1;
      g2.strokeRect(x + 0.5, y + 3.5, Math.max(1, w - 1), S.rowH - 8);
      g2.lineWidth = 1;
      if (w > 40) { g2.save(); g2.beginPath(); g2.rect(x, y, w, S.rowH); g2.clip(); g2.fillStyle = "#eceff5"; g2.fillText(c.name, x + 6, y + 12); g2.restore(); }
      if (sel) for (const hx of [x, x + w]) { g2.fillStyle = "#ffa53d"; g2.fillRect(hx - 5, mid - 16, 10, 32); g2.fillStyle = "#1a0f02"; g2.fillRect(hx - 1, mid - 9, 2, 18); }
    }
  });
  if (S.range) {
    const x = xOf(S.range.a), w = (S.range.b - S.range.a) * S.pps, i = S.tracks.findIndex((t) => t.id === S.trackId);
    g2.fillStyle = "rgba(167,139,250,.14)"; g2.fillRect(x, 0, w, cssH);
    g2.fillStyle = "rgba(167,139,250,.28)"; g2.fillRect(x, Math.max(HEAD, rowY(i)), w, S.rowH);
  }
  if (S.dropHint) {
    g2.strokeStyle = "#ffd28f"; g2.lineWidth = 3; g2.setLineDash([6, 4]);
    g2.strokeRect(xOf(S.dropHint.a), HEAD, (S.dropHint.b - S.dropHint.a) * S.pps, cssH - HEAD - 2);
    g2.setLineDash([]); g2.lineWidth = 1;
  }
  // Ruler and subtitle lane stay on top while tracks scroll
  g2.fillStyle = "#0e1117"; g2.fillRect(0, 0, cssW, HEAD);
  const step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => s * S.pps >= 64) || 600;
  g2.fillStyle = "#9ea7b8"; g2.strokeStyle = "#353d4c";
  for (let t = Math.floor(tOf(0) / step) * step; xOf(t) < cssW; t += step) {
    const x = Math.round(xOf(t)) + 0.5;
    g2.beginPath(); g2.moveTo(x, RULER - 8); g2.lineTo(x, RULER); g2.stroke();
    g2.fillText(step < 1 ? fmt(t) : fmt(t).slice(0, -3), x + 3, 12);
  }
  for (const l of S.loops) { g2.fillStyle = "rgba(255,210,143,.8)"; g2.fillRect(xOf(l.a), 0, Math.max(2, (l.b - l.a) * S.pps), 3); }
  if (S.range) { g2.fillStyle = "#a78bfa"; g2.fillRect(xOf(S.range.a), RULER - 5, (S.range.b - S.range.a) * S.pps, 5); }
  for (const c of S.cues) {
    const x = xOf(c.start), w = (c.end - c.start) * S.pps, sel = c.id === S.cueId;
    if (x > cssW || x + w < 0) continue;
    g2.fillStyle = sel ? "#4a3a1f" : "#2a2342"; g2.fillRect(x, RULER + 3, Math.max(2, w - 1), CUE_H - 6);
    g2.save(); g2.beginPath(); g2.rect(x, RULER, w - 2, CUE_H); g2.clip(); g2.fillStyle = "#eceff5"; g2.fillText(`${c.character}: ${c.text}`, x + 5, RULER + CUE_H / 2); g2.restore();
    if (sel) { g2.fillStyle = "#ffa53d"; g2.fillRect(x - 3, RULER + 3, 6, CUE_H - 6); g2.fillRect(x + w - 3, RULER + 3, 6, CUE_H - 6); }
  }
  const px = xOf(S.playhead);
  g2.fillStyle = "#ff6b6b"; g2.fillRect(px - 1, 0, 2, cssH);
  g2.beginPath(); g2.moveTo(px - 7, 0); g2.lineTo(px + 7, 0); g2.lineTo(px, 10); g2.fill();
}

function snapTime(t, skip) {
  const pts = [0, S.playhead, ...S.tracks.flatMap((tr) => tr.clips.filter((c) => c.id !== skip).flatMap((c) => [c.start, clipEnd(c)])), ...S.cues.filter((c) => c.id !== skip).flatMap((c) => [c.start, c.end])];
  let best = t, d = 9 / S.pps;
  for (const p of pts) if (Math.abs(p - t) < d) { d = Math.abs(p - t); best = p; }
  return best;
}
function hit(x, y, coarse) {
  const t = tOf(x), slop = coarse ? 22 : 7;
  if (y < RULER) return { zone: "ruler", t };
  if (y < HEAD) {
    const sel = S.cues.find((c) => c.id === S.cueId);
    if (sel) for (const side of ["start", "end"]) if (Math.abs(x - xOf(sel[side])) <= slop) return { zone: "cueEdge", t, cue: sel, side };
    return { zone: "cue", t, cue: S.cues.find((c) => t >= c.start && t < c.end) };
  }
  const track = S.tracks[Math.floor((y - HEAD + S.scrollY) / S.rowH)];
  const f = findClip();
  if (f && track === f.track) {
    const l = Math.abs(x - xOf(f.clip.start)), r = Math.abs(x - xOf(clipEnd(f.clip)));
    if (Math.min(l, r) <= Math.min(slop, f.clip.len * S.pps / 3 + 4)) return { zone: "trim", t, track, clip: f.clip, side: l < r ? "start" : "end" };
  }
  return { zone: "track", t, track, clip: track && [...track.clips].reverse().find((c) => t >= c.start && t < clipEnd(c)) };
}

function zoomTo(pps, anchorX = cssW / 2) {
  const t = tOf(anchorX);
  S.pps = clamp(pps, 2, 4000);
  S.scrollX = Math.max(0, t * S.pps - anchorX);
  $("zoom").value = Math.log(S.pps / 2) / Math.log(2000);
  redraw();
}
function scrollBy(dx, dy) {
  S.scrollX = clamp(S.scrollX + dx, 0, Math.max(0, (projectEnd() + 30) * S.pps - cssW));
  S.scrollY = clamp(S.scrollY + dy, 0, Math.max(0, S.tracks.length * S.rowH + HEAD - cssH));
  $("heads").scrollTop = S.scrollY;
  redraw();
}

function wireTimeline() {
  cv = $("timeline"); g2 = cv.getContext("2d");
  const resize = () => {
    const r = cv.parentElement.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    cssW = r.width; cssH = r.height; cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr); redraw();
  };
  new ResizeObserver(resize).observe(cv.parentElement);
  const pts = new Map();
  let drag = null, pinch = null, holdTimer = 0;
  const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const endHold = () => clearTimeout(holdTimer);

  cv.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    cv.setPointerCapture(e.pointerId);
    const p = pos(e);
    pts.set(e.pointerId, p);
    if (pts.size === 2) { // second finger: cancel whatever the first started and pinch
      endHold();
      if (drag?.before) Object.assign(S, JSON.parse(drag.before));
      drag = null;
      const [a, b] = [...pts.values()];
      pinch = { dx: Math.abs(a.x - b.x), dy: Math.abs(a.y - b.y), pps: S.pps, rowH: S.rowH, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      return;
    }
    const touch = e.pointerType !== "mouse", h = hit(p.x, p.y, touch);
    drag = { ...h, x: p.x, y: p.y, lx: p.x, ly: p.y, moved: false, touch, wasSelected: h.clip?.id === S.clipId };
    if (h.zone === "trim") drag.orig = { ...h.clip };
    if (h.zone === "cueEdge") drag.before = snapshot();
    if (h.zone === "trim") drag.before = snapshot();
    if (h.zone === "track" && touch) holdTimer = setTimeout(() => { if (drag && !drag.moved) { selectAt(drag); openMenu(e.clientX, e.clientY, drag.t); drag = null; navigator.vibrate?.(15); } }, 500);
  });

  cv.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return;
    const p = pos(e);
    pts.set(e.pointerId, p);
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (pinch.dx > 40) zoomTo(pinch.pps * Math.max(20, Math.abs(a.x - b.x)) / pinch.dx, mx);
      if (pinch.dy > 60) { S.rowH = clamp(pinch.rowH * Math.abs(a.y - b.y) / pinch.dy, 56, 220); renderHeads(); }
      scrollBy(pinch.mx - mx, pinch.my - my);
      pinch.mx = mx; pinch.my = my;
      return;
    }
    if (!drag) return;
    const dx = p.x - drag.x, dy = p.y - drag.y;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < (drag.touch ? 9 : 4)) return;
      drag.moved = true; endHold();
      // A finger only moves a clip that is already selected, so scrolling never shifts audio by accident.
      if (drag.zone === "track") {
        if (drag.clip && (!drag.touch || drag.wasSelected)) { drag.zone = "move"; drag.before = snapshot(); drag.orig = { ...drag.clip }; S.clipId = drag.clip.id; S.trackId = drag.track.id; S.range = null; }
        else drag.zone = "pan";
      } else if (drag.zone === "cue") {
        if (drag.cue && drag.cue.id === S.cueId) { drag.zone = "cueMove"; drag.before = snapshot(); drag.orig = { ...drag.cue }; }
        else drag.zone = "pan";
      }
    }
    const t = tOf(p.x), dt = dx / S.pps;
    if (drag.zone === "pan") scrollBy(drag.lx - p.x, drag.ly - p.y);
    else if (drag.zone === "ruler") { const a = drag.t; S.range = { a: Math.min(a, t), b: Math.max(a, t) }; }
    else if (drag.zone === "move") {
      const c = drag.clip;
      let start = Math.max(0, drag.orig.start + dt);
      const s1 = snapTime(start, c.id), e1 = snapTime(start + c.len, c.id);
      start = s1 !== start ? s1 : Math.max(0, e1 - c.len);
      c.start = start;
      const to = S.tracks[Math.floor((p.y - HEAD + S.scrollY) / S.rowH)], from = findClip(c.id).track;
      if (to && to !== from) { from.clips.splice(from.clips.indexOf(c), 1); to.clips.push(c); S.trackId = to.id; }
    } else if (drag.zone === "trim") {
      const c = drag.clip, o = drag.orig;
      if (drag.side === "start") {
        const start = clamp(snapTime(o.start + dt, c.id), Math.max(0, o.start - o.off), o.start + o.len - MIN_LEN), k = start - o.start;
        c.start = start; c.off = o.off + k; c.len = o.len - k;
      } else c.len = clamp(snapTime(o.start + o.len + dt, c.id) - o.start, MIN_LEN, sourceLen(c.src) - o.off);
      c.fadeIn = Math.min(o.fadeIn, c.len); c.fadeOut = Math.min(o.fadeOut, c.len);
    } else if (drag.zone === "cueMove") {
      const len = drag.orig.end - drag.orig.start, start = Math.max(0, snapTime(drag.orig.start + dt, drag.cue.id));
      drag.cue.start = start; drag.cue.end = start + len;
    } else if (drag.zone === "cueEdge") {
      const c = drag.cue;
      if (drag.side === "start") c.start = clamp(snapTime(t, c.id), 0, c.end - 0.05);
      else c.end = Math.max(c.start + 0.05, snapTime(t, c.id));
    }
    drag.lx = p.x; drag.ly = p.y;
    redraw();
  });

  const up = (e) => {
    if (!pts.delete(e.pointerId)) return;
    endHold();
    if (pinch) { if (!pts.size) pinch = null; return; }
    const d = drag;
    drag = null;
    if (!d) return;
    if (e.type === "pointercancel") { if (d.before) Object.assign(S, JSON.parse(d.before)); return changed(); }
    if (!d.moved) {
      if (d.zone === "ruler") { S.range = null; seek(d.t); }
      else if (d.zone === "cue") { S.cueId = d.cue?.id || null; if (d.cue) showSheet("subs"); else seek(d.t); }
      else if (d.zone === "track") { selectAt(d); if (!d.clip) seek(d.t); }
      return changed(false);
    }
    if (d.before) commit(d.before);
    if (d.zone === "ruler" && S.range && S.range.b - S.range.a < 0.02) S.range = null;
    changed(false);
  };
  cv.addEventListener("pointerup", up);
  cv.addEventListener("pointercancel", up);
  cv.addEventListener("contextmenu", (e) => { e.preventDefault(); if (e.pointerType === "touch" || drag?.touch) return; const p = pos(e), h = hit(p.x, p.y); if (h.zone === "track") { selectAt(h); changed(false); openMenu(e.clientX, e.clientY, h.t); } });
  cv.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) zoomTo(S.pps * Math.exp(-e.deltaY * 0.0025), pos(e).x);
    else if (e.shiftKey) scrollBy(e.deltaY, 0);
    else scrollBy(e.deltaX, e.deltaY);
  }, { passive: false });
}
function selectAt(h) {
  if (h.track) S.trackId = h.track.id;
  S.clipId = h.clip?.id || null;
  if (S.range && (h.t < S.range.a || h.t > S.range.b)) S.range = null;
}
