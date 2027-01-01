/* Head Studio, phase two (icons, per-character finishing, PNG sequence zip / PNG / WebM export).
   Plain JavaScript, zero runtime dependencies.
   build.py injects `const HEAD_ICONS = {...};` and `const LIB_SVG = "...";` before this file. */
(() => {
"use strict";
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, u) => a + (b - a) * u;
const r3 = (v) => Math.round(v * 1000) / 1000;
const uid = () => Math.random().toString(36).slice(2, 9);
const SHAPES = ["rest", "AI", "E", "O", "U", "WQ", "FV", "L", "MBP", "etc"];
const LETTER = { A: "MBP", B: "etc", C: "E", D: "AI", E: "O", F: "U", G: "FV", H: "L", X: "rest" };
const TYPE_NAME = { grid9: "9-DOF", static: "Static", "strip-h": "Strip H", "strip-v": "Strip V" };
const WARP_KEYS = ["TLx", "TLy", "TRx", "TRy", "BLx", "BLy", "BRx", "BRy"];
const WARP_MIRROR = { TLx: "TRx", TRx: "TLx", TLy: "TRy", TRy: "TLy", BLx: "BRx", BRx: "BLx", BLy: "BRy", BRy: "BLy" };
const DEFAULT_FINISH = () => ({ brightness: 1, contrast: 1, saturation: 1, tint: "#ffaa55", tintAmt: 0 });
const ICONS = typeof HEAD_ICONS !== "undefined" ? HEAD_ICONS : {};

const S = {
  name: "Untitled head", fps: 24, t: 0, playing: false, loop: true, frames: true, ppf: 8,
  chars: [], selChar: null, selHead: null, sel: "chars",
  drag: null, ballDrag: false, backNow: false, nodder: null, onion: false,
  mouthPng: {}, sheetMode: "lines", cropCell: 0, lineDrag: null, blinkLen: 4,
  exporting: false, exportAbort: false,
  matte: { pass: "colour", choke: 0, feather: 0, hard: false, level: 128, invert: false }, mattePreview: false,
  cache: new Map(), view: null, cropView: null, cropDrag: false, last: performance.now(),
};

/* ---------- helpers ---------- */
function toast(msg, kind = "") {
  const t = document.createElement("div");
  t.className = "toast " + kind;
  t.textContent = msg;
  $("toasts").appendChild(t);
  setTimeout(() => t.remove(), 3400);
}
function getImg(src) {
  let im = S.cache.get(src);
  if (!im) {
    im = new Image();
    im.onload = () => render();
    im.src = src;
    S.cache.set(src, im);
  }
  return im;
}
function waitImg(src) {
  if (!src) return Promise.resolve(null);
  const im = getImg(src);
  if (im.complete && im.naturalWidth) return Promise.resolve(im);
  return new Promise((res) => {
    const done = () => res(im.naturalWidth ? im : null);
    im.addEventListener("load", done, { once: true });
    im.addEventListener("error", () => res(null), { once: true });
  });
}
function readDataURL(file) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = rej;
    fr.readAsDataURL(file);
  });
}
function pickFile(accept, multiple, cb) {
  const fp = $("filePick");
  fp.accept = accept;
  fp.multiple = multiple;
  fp.value = "";
  fp.onchange = () => { const f = [...fp.files]; fp.onchange = null; if (f.length) cb(f); };
  fp.click();
}
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}
function fit(cv, ctx) {
  const r = cv.getBoundingClientRect();
  const d = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) {
    cv.width = Math.round(w * d);
    cv.height = Math.round(h * d);
  }
  ctx.setTransform(d, 0, 0, d, 0, 0);
}
function ensureCharFinish(ch) {
  if (!ch) return DEFAULT_FINISH();
  if (!ch.finish || typeof ch.finish !== "object") ch.finish = DEFAULT_FINISH();
  const f = ch.finish;
  f.brightness = clamp(Number.isFinite(f.brightness) ? f.brightness : 1, 0.4, 1.8);
  f.contrast = clamp(Number.isFinite(f.contrast) ? f.contrast : 1, 0.4, 1.8);
  f.saturation = clamp(Number.isFinite(f.saturation) ? f.saturation : 1, 0, 2);
  f.tint = typeof f.tint === "string" ? f.tint : "#ffaa55";
  f.tintAmt = clamp(Number.isFinite(f.tintAmt) ? f.tintAmt : 0, 0, 0.6);
  return f;
}
function finishFilterStr(ch) {
  const f = ensureCharFinish(ch);
  if (f.brightness === 1 && f.contrast === 1 && f.saturation === 1) return "none";
  return `brightness(${f.brightness}) contrast(${f.contrast}) saturate(${f.saturation})`;
}
function isFinishNeutral(ch) {
  const f = ensureCharFinish(ch);
  return f.brightness === 1 && f.contrast === 1 && f.saturation === 1 && f.tintAmt <= 0.001;
}
function curChar() { return S.chars.find((c) => c.id === S.selChar) || null; }
function curHead() { const c = curChar(); return c ? c.heads.find((h) => h.id === S.selHead) || null : null; }
function newHead(type, name) {
  return {
    id: uid(), name, type, front: null, back: null,
    xs: [0, 1 / 3, 2 / 3, 1], ys: [0, 1 / 3, 2 / 3, 1],
    cen: Array(9).fill(null),
    strip: { count: 5, centre: 2, lo: -1, hi: 1 },
    mouth: { x: 0, y: 0, scale: 1, move: 0.15 },
    backMouth: { x: 0, y: 0 }, lipAlone: false, backMode: "hide",
    eye: { x: 0.6, y: 0.35, w: 0.12, h: 0.1, ax: 0.5, mirror: true, skin: "#e8b899" },
    warp: {}, key: { on: false, colour: "#ffffff", tol: 24 },
  };
}
function cellCount(hd) { return hd.type === "grid9" ? 9 : hd.type.startsWith("strip") ? hd.strip.count : 1; }
function cellRect(hd, idx, W, H) {
  if (hd.type === "grid9") {
    const col = idx % 3, row = Math.floor(idx / 3);
    return { sx: hd.xs[col] * W, sy: hd.ys[row] * H, sw: (hd.xs[col + 1] - hd.xs[col]) * W, sh: (hd.ys[row + 1] - hd.ys[row]) * H };
  }
  if (hd.type === "strip-h") { const cw = W / hd.strip.count; return { sx: idx * cw, sy: 0, sw: cw, sh: H }; }
  if (hd.type === "strip-v") { const ch = H / hd.strip.count; return { sx: 0, sy: idx * ch, sw: W, sh: ch }; }
  return { sx: 0, sy: 0, sw: W, sh: H };
}
function cellIndexAt(hd, nx, ny) {
  if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return -1;
  if (hd.type === "grid9") {
    const col = nx < hd.xs[1] ? 0 : nx < hd.xs[2] ? 1 : 2;
    const row = ny < hd.ys[1] ? 0 : ny < hd.ys[2] ? 1 : 2;
    return row * 3 + col;
  }
  if (hd.type === "strip-h") return Math.min(hd.strip.count - 1, Math.floor(nx * hd.strip.count));
  if (hd.type === "strip-v") return Math.min(hd.strip.count - 1, Math.floor(ny * hd.strip.count));
  return 0;
}

/* ---------- pose, keys, lips, blinks ---------- */
function poseAt(ch, t) {
  const ks = ch ? [...ch.keys].sort((a, b) => a.t - b.t) : [];
  if (!ks.length) return { yaw: 0, pitch: 0, back: false };
  if (t <= ks[0].t) return { yaw: ks[0].yaw, pitch: ks[0].pitch, back: ks[0].back };
  const last = ks[ks.length - 1];
  if (t >= last.t) return { yaw: last.yaw, pitch: last.pitch, back: last.back };
  let i = 0;
  while (ks[i + 1].t < t) i++;
  const a = ks[i], b = ks[i + 1];
  const u = (t - a.t) / (b.t - a.t);
  return { yaw: lerp(a.yaw, b.yaw, u), pitch: lerp(a.pitch, b.pitch, u), back: a.back };
}
function currentPose() {
  if (S.drag) return S.drag;
  if (S.nodder) {
    const e = (performance.now() - S.nodder.t0) / 1200;
    const v = Math.sin(e * Math.PI * 2) * 0.8;
    return S.nodder.axis === "yaw" ? { yaw: v, pitch: 0, back: false } : { yaw: 0, pitch: v, back: false };
  }
  return poseAt(curChar(), S.t);
}
function upsertKey(ch, t, p) {
  t = Math.round(t);
  const e = ch.keys.find((k) => k.t === t);
  const vals = { yaw: r3(p.yaw), pitch: r3(p.pitch), back: !!p.back };
  if (e) Object.assign(e, vals); else ch.keys.push({ t, ...vals });
  ch.keys.sort((a, b) => a.t - b.t);
}
function maxFrame(ch) {
  if (!ch) return 48;
  let m = 48;
  for (const k of ch.keys) m = Math.max(m, k.t);
  for (const c of ch.lips) m = Math.max(m, c.t);
  for (const b of ch.blinks) m = Math.max(m, b.t + b.len);
  return m;
}
function maxProjectFrame() {
  if (!S.chars.length) return 48;
  let m = 48;
  for (const c of S.chars) m = Math.max(m, maxFrame(c));
  return m;
}
function lipShapeAt(ch, t) {
  if (!ch || !ch.lips.length) return "rest";
  let s = "rest";
  for (const c of ch.lips) { if (c.t <= t) s = c.shape; else break; }
  return s;
}
function blinkAt(ch, t) {
  if (!ch) return -1;
  for (const b of ch.blinks) if (t >= b.t && t < b.t + b.len) return (t - b.t) / b.len;
  return -1;
}
function lastKeyBefore(ch, t) { let r = null; if (ch) for (const k of ch.keys) if (k.t < t - 0.001) r = k; return r; }
function firstKeyAfter(ch, t) { if (ch) for (const k of ch.keys) if (k.t > t + 0.001) return k; return null; }

/* Lip file parsing: Moho / Papagayo (frame + name), Rhubarb (seconds + letter). */
function parseLips(text, fps) {
  const lines = text.split(/\r?\n/).map((l) => l.trim())
    .filter((l) => l && !/^MohoSwitch/i.test(l) && !l.startsWith("#"));
  const rows = lines.map((l) => l.split(/\s+/)).filter((p) => p.length >= 2);
  const cues = [];
  const frameRows = rows.filter((p) => !p[0].includes("."));
  const base = frameRows.length && Math.min(...frameRows.map((p) => parseInt(p[0], 10))) === 1 ? 1 : 0;
  for (const p of rows) {
    const name = p[1];
    if (p[0].includes(".")) {
      const shape = LETTER[name.toUpperCase()] || (SHAPES.includes(name) ? name : "rest");
      cues.push({ t: Math.round(parseFloat(p[0]) * fps), shape });
    } else {
      const f = parseInt(p[0], 10);
      if (Number.isNaN(f)) continue;
      let shape = LETTER[name.toUpperCase()];
      if (!shape || name.length > 1) {
        const hit = SHAPES.find((s) => s.toLowerCase() === name.toLowerCase());
        shape = hit || "rest";
      }
      cues.push({ t: f - base, shape });
    }
  }
  cues.sort((a, b) => a.t - b.t);
  return cues;
}

/* ---------- sheet sampling ---------- */
const keyCache = new Map(); // head id -> { id, canvas }
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) || 0);
/** The sheet image to draw: the file itself, or a copy with its background removed. */
function sheetImage(hd, sheet, back) {
  const im = getImg(sheet.src);
  if (!im.naturalWidth || !hd.key || !hd.key.on) return im;
  const slot = hd.id + (back ? ":b" : ":f"), id = `${sheet.src.length}:${sheet.src.slice(-64)}:${hd.key.colour}:${hd.key.tol}`;
  let hit = keyCache.get(slot);
  if (!hit || hit.id !== id) {
    const cv = document.createElement("canvas");
    cv.width = cv.naturalWidth = im.naturalWidth; cv.height = cv.naturalHeight = im.naturalHeight;
    const cx = cv.getContext("2d", { willReadFrequently: true });
    cx.drawImage(im, 0, 0);
    const px = cx.getImageData(0, 0, cv.width, cv.height);
    keyOutBackground(px.data, cv.width, cv.height, hexRgb(hd.key.colour), hd.key.tol);
    cx.putImageData(px, 0, 0);
    hit = { id, canvas: cv };
    keyCache.set(slot, hit);
  }
  return hit.canvas;
}
/** True when a sheet has no see-through pixels, so its matte would be a plain rectangle. */
function isOpaque(im) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  cx.imageSmoothingEnabled = false;
  cx.drawImage(im, 0, 0, 64, 64);
  const d = cx.getImageData(0, 0, 64, 64).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return false;
  return true;
}
function pickFrame(hd, pose, back) {
  const useBack = !!(back && hd.back);
  const sheet = useBack ? hd.back : hd.front;
  if (!sheet) return null;
  const im = sheetImage(hd, sheet, useBack);
  if (!im.naturalWidth) return null;
  const W = im.naturalWidth, H = im.naturalHeight;
  let idx = 0;
  if (hd.type === "grid9") {
    const col = clamp(Math.round(pose.yaw + 1), 0, 2);
    const row = clamp(Math.round(1 - pose.pitch), 0, 2);
    idx = row * 3 + col;
  } else if (hd.type === "strip-h" || hd.type === "strip-v") {
    const n = hd.strip.count, c = hd.strip.centre;
    const v = clamp(hd.type === "strip-h" ? pose.yaw : -pose.pitch, hd.strip.lo, hd.strip.hi);
    idx = clamp(v >= 0 ? c + Math.round(v * (n - 1 - c)) : c + Math.round(v * c), 0, n - 1);
  }
  return { im, rect: cellRect(hd, idx, W, H), idx };
}

function warpDraw(ctx, im, x, y, w, h, wp) {
  const W = im.naturalWidth, H = im.naturalHeight;
  const g = (k) => (wp[k] || 0);
  const s = [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }];
  const d = [
    { x: x + g("TLx") * w, y: y + g("TLy") * h },
    { x: x + w + g("TRx") * w, y: y + g("TRy") * h },
    { x: x + w + g("BRx") * w, y: y + h + g("BRy") * h },
    { x: x + g("BLx") * w, y: y + h + g("BLy") * h },
  ];
  triDraw(ctx, im, [s[0], s[1], s[2]], [d[0], d[1], d[2]]);
  triDraw(ctx, im, [s[0], s[2], s[3]], [d[0], d[2], d[3]]);
}
function triDraw(ctx, im, s, d) {
  const [s0, s1, s2] = s, [d0, d1, d2] = d;
  const den = s0.x * (s1.y - s2.y) + s1.x * (s2.y - s0.y) + s2.x * (s0.y - s1.y);
  if (!den) return;
  const a = (d0.x * (s1.y - s2.y) + d1.x * (s2.y - s0.y) + d2.x * (s0.y - s1.y)) / den;
  const b = (d0.y * (s1.y - s2.y) + d1.y * (s2.y - s0.y) + d2.y * (s0.y - s1.y)) / den;
  const c = (d0.x * (s2.x - s1.x) + d1.x * (s0.x - s2.x) + d2.x * (s1.x - s0.x)) / den;
  const dd = (d0.y * (s2.x - s1.x) + d1.y * (s0.x - s2.x) + d2.y * (s1.x - s0.x)) / den;
  const e = (d0.x * (s1.x * s2.y - s2.x * s1.y) + d1.x * (s2.x * s0.y - s0.x * s2.y) + d2.x * (s0.x * s1.y - s1.x * s0.y)) / den;
  const f = (d0.y * (s1.x * s2.y - s2.x * s1.y) + d1.y * (s2.x * s0.y - s0.x * s2.y) + d2.y * (s0.x * s1.y - s1.x * s0.y)) / den;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(d0.x, d0.y); ctx.lineTo(d1.x, d1.y); ctx.lineTo(d2.x, d2.y); ctx.closePath(); ctx.clip();
  ctx.transform(a, b, c, dd, e, f);
  ctx.drawImage(im, 0, 0);
  ctx.restore();
}

let libDoc = null;
const libUrls = new Map();
function libSrc(shape) {
  if (libUrls.has(shape)) return libUrls.get(shape);
  if (typeof LIB_SVG === "undefined") return null;
  if (!libDoc) libDoc = new DOMParser().parseFromString(LIB_SVG, "image/svg+xml");
  const g = libDoc.querySelector("#shape-" + shape);
  const url = g ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120">${new XMLSerializer().serializeToString(g)}</svg>`) : null;
  libUrls.set(shape, url);
  return url;
}
function mouthImg(shape) {
  if ($("mouthMode").value === "png") {
    const src = S.mouthPng[shape] || S.mouthPng.rest;
    return src ? getImg(src) : null;
  }
  const src = libSrc(shape);
  return src ? getImg(src) : null;
}

/* Paint one character head (plus optional blink, mouth, warp, and per-character finishing). */
function _paintHeadRaw(ctx, hd, ch, pose, W, H, showMouth, tVal, padRatio = 0.8) {
  const back = !!pose.back && !!hd.back;
  const fr = pickFrame(hd, pose, back);
  if (!fr) return;
  const r = fr.rect;
  const sc = Math.min((W * padRatio) / r.sw, (H * padRatio) / r.sh);
  const dw = r.sw * sc, dh = r.sh * sc, dx = (W - dw) / 2, dy = (H - dh) / 2;
  ctx.drawImage(fr.im, r.sx, r.sy, r.sw, r.sh, dx, dy, dw, dh);
  if (showMouth) {
    const cen = hd.cen[fr.idx] || { x: 0.5, y: 0.5 };
    const cx = dx + cen.x * dw, cy = dy + cen.y * dh;
    const anX = hd.lipAlone ? cx : dx + dw / 2;
    const anY = hd.lipAlone ? cy : dy + dh / 2;
    const p = back ? -1 : blinkAt(ch, tVal);
    if (p >= 0) {
      const e = hd.eye;
      const s = Math.max(0.05, 1 - Math.sin(Math.PI * p));
      const ex = dx + e.x * dw, ey = dy + e.y * dh, ew = e.w * dw, eh = e.h * dh;
      const sx = r.sx + e.x * r.sw, sy = r.sy + e.y * r.sh, sw = e.w * r.sw, sh = e.h * r.sh;
      const xs = [ex];
      if (e.mirror) xs.push(dx + (2 * e.ax - e.x - e.w) * dw);
      for (const x of xs) {
        ctx.fillStyle = e.skin;
        ctx.fillRect(x, ey, ew, eh);
        ctx.drawImage(fr.im, sx, sy, sw, sh, x, ey + (eh - eh * s) / 2, ew, eh * s);
      }
    }
    if (!back || hd.backMode === "swap") {
      const off = back ? hd.backMouth : hd.mouth;
      const shape = lipShapeAt(ch, tVal);
      const im = mouthImg(shape);
      if (im && im.naturalWidth) {
        const mw = hd.mouth.scale * dw * 0.32;
        const mh = mw * im.naturalHeight / im.naturalWidth;
        const px = anX + off.x * dw + pose.yaw * hd.mouth.move * dw * 0.08 - mw / 2;
        const py = anY + off.y * dh - pose.pitch * hd.mouth.move * dh * 0.08 - mh / 2;
        const wp = hd.warp[shape];
        if (wp && WARP_KEYS.some((k) => wp[k])) warpDraw(ctx, im, px, py, mw, mh, wp);
        else ctx.drawImage(im, px, py, mw, mh);
      }
    }
  }
}

let _finCv = null;
let pinch = null, scrubbing = false; // timeline gesture state, read by render()
function paintHead(ctx, hd, ch, pose, alpha, W, H, showMouth, tOverride, padRatio = 0.8) {
  const tVal = typeof tOverride === "number" ? tOverride : S.t;
  const f = ensureCharFinish(ch);
  ctx.save();
  ctx.globalAlpha = alpha;
  if (!showMouth || isFinishNeutral(ch)) {
    _paintHeadRaw(ctx, hd, ch, pose, W, H, showMouth, tVal, padRatio);
  } else {
    // Render character onto a clean scratch layer so finishing filter + tint respect alpha transparency
    if (!_finCv) _finCv = document.createElement("canvas");
    const k = ctx.getTransform().a || 1;
    const iw = Math.max(1, Math.round(W * k)), ih = Math.max(1, Math.round(H * k));
    if (_finCv.width !== iw || _finCv.height !== ih) { _finCv.width = iw; _finCv.height = ih; }
    const fctx = _finCv.getContext("2d");
    fctx.setTransform(1, 0, 0, 1, 0, 0);
    fctx.clearRect(0, 0, iw, ih);
    fctx.save();
    fctx.filter = finishFilterStr(ch);
    _paintHeadRaw(fctx, hd, ch, pose, iw, ih, showMouth, tVal, padRatio);
    fctx.restore();
    if (f.tintAmt > 0.001) {
      fctx.save();
      fctx.globalCompositeOperation = "source-atop";
      fctx.globalAlpha = f.tintAmt;
      fctx.fillStyle = f.tint;
      fctx.fillRect(0, 0, iw, ih);
      fctx.restore();
    }
    ctx.drawImage(_finCv, 0, 0, W, H);
  }
  ctx.restore();
}

/* ---------- zero-dependency ZIP writer (STORE, CRC32) ---------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function buildZip(entries) {
  // entries: [{ name: string, data: Uint8Array }]
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() >> 1) & 31);
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);

  for (const e of entries) {
    const nameBytes = enc.encode(e.name);
    const data = e.data instanceof Uint8Array ? e.data : new Uint8Array(e.data);
    const crc = crc32(data);
    const lfh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lfh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE (PNGs are already compressed)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lfh.set(nameBytes, 30);
    parts.push(lfh, data);

    const cdh = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cdh.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    cdh.set(nameBytes, 46);
    central.push(cdh);

    offset += lfh.length + data.length;
  }

  let cdSize = 0;
  for (const c of central) cdSize += c.length;
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...parts, ...central, eocd], { type: "application/zip" });
}

/* ---------- export rendering ---------- */
function getExportSettings() {
  const scope = $("expScope").value;
  const bgMode = $("expBgMode").value;
  const bgColor = $("expBgColor").value || "#00b140";
  const resVal = $("expRes").value;
  let w = 720, h = 720;
  if (resVal === "custom") {
    w = clamp(Math.round(parseFloat($("expW").value) || 720), 64, 4096);
    h = clamp(Math.round(parseFloat($("expH").value) || 720), 64, 4096);
  } else {
    const parts = resVal.split("x").map(Number);
    w = parts[0] || 720; h = parts[1] || 720;
  }
  const start = Math.max(0, Math.round(parseFloat($("expStart").value) || 0));
  const end = Math.max(start, Math.round(parseFloat($("expEnd").value) || start));
  const prefix = ($("expPrefix").value || "head").replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "head";
  const pad = clamp(Math.round(parseFloat($("expPad").value) || 4), 2, 6);
  return { scope, bgMode, bgColor, w, h, start, end, prefix, pad, matte: { ...S.matte } };
}
function getExportTargets(scope) {
  if (scope === "all") {
    return S.chars
      .map((ch) => ({ ch, hd: ch.heads.find((h) => h.front) || null }))
      .filter((t) => !!t.hd);
  }
  const ch = curChar(), hd = curHead();
  return ch && hd && hd.front ? [{ ch, hd }] : [];
}
/** pass: "colour" or "matte". The matte is made from the same drawing, so the two line up pixel for pixel. */
function renderExportFrame(canvas, frameNum, opts, pass = "colour", pose = null) {
  const ctx = canvas.getContext("2d", { willReadFrequently: pass === "matte" });
  if (canvas.width !== opts.w || canvas.height !== opts.h) {
    canvas.width = opts.w;
    canvas.height = opts.h;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, opts.w, opts.h);
  if (pass === "colour" && opts.bgMode === "solid") {
    ctx.fillStyle = opts.bgColor;
    ctx.fillRect(0, 0, opts.w, opts.h);
  }
  for (const tgt of opts.targets) {
    paintHead(ctx, tgt.hd, tgt.ch, pose || poseAt(tgt.ch, frameNum), 1, opts.w, opts.h, true, frameNum, 0.88);
  }
  if (pass === "matte") {
    const px = ctx.getImageData(0, 0, opts.w, opts.h);
    matteFromRGBA(px.data, opts.w, opts.h, opts.matte);
    ctx.putImageData(px, 0, 0);
  }
}
const passesOf = (opts) => (opts.matte.pass === "both" ? ["colour", "matte"] : [opts.matte.pass]);
const frameName = (opts, pass, f) => `${opts.prefix}${pass === "matte" ? "_matte" : ""}_${String(f).padStart(opts.pad, "0")}.png`;
function warnOpaque(opts) {
  if (opts.matte.pass === "colour") return;
  const bad = opts.targets.filter((t) => { const im = sheetImage(t.hd, t.hd.front, false); return im.naturalWidth && isOpaque(im); });
  if (bad.length) toast("A head sheet has a solid background, so its matte is a rectangle. Turn on 'Remove sheet background' in the Heads tab.", "error");
}
function setExportProgress(active, pct = 0, text = "") {
  S.exporting = active;
  $("expProgress").hidden = !active;
  $("expProgFill").style.width = `${clamp(pct, 0, 100).toFixed(1)}%`;
  $("expProgText").textContent = text;
  $("exportBtn").disabled = active;
  $("exportFrameBtn").disabled = active;
  $("exportWebmBtn").disabled = active;
}
function canvasToPngBytes(canvas) {
  return new Promise((res, rej) => {
    canvas.toBlob(async (blob) => {
      if (!blob) return rej(new Error("Could not encode PNG frame"));
      res(new Uint8Array(await blob.arrayBuffer()));
    }, "image/png");
  });
}
async function preloadExportAssets(targets) {
  const waits = [];
  for (const tgt of targets) {
    if (tgt.hd.front) waits.push(waitImg(tgt.hd.front.src));
    if (tgt.hd.back) waits.push(waitImg(tgt.hd.back.src));
  }
  for (const s of SHAPES) {
    const src = $("mouthMode").value === "png" ? (S.mouthPng[s] || S.mouthPng.rest) : libSrc(s);
    if (src) waits.push(waitImg(src));
  }
  await Promise.all(waits);
}

async function exportPngSequenceZip() {
  if (S.exporting) return;
  const opts = getExportSettings();
  opts.targets = getExportTargets(opts.scope);
  if (!opts.targets.length) return toast("Add a character and load a front head sheet first", "error");

  const total = opts.end - opts.start + 1, passes = passesOf(opts);
  S.exportAbort = false;
  setExportProgress(true, 0, `Preparing ${total} frame(s)…`);
  const off = document.createElement("canvas");
  try {
    await preloadExportAssets(opts.targets);
    warnOpaque(opts);
    const files = [];
    for (let i = 0; i < total; i++) {
      if (S.exportAbort) { toast("Export cancelled", ""); return; }
      const f = opts.start + i;
      for (const pass of passes) {
        renderExportFrame(off, f, opts, pass);
        const data = await canvasToPngBytes(off);
        files.push({ name: (passes.length > 1 ? `${pass}/` : "") + frameName(opts, pass, f), data });
      }
      setExportProgress(true, ((i + 1) / total) * 92, `Rendering frame ${i + 1} / ${total}`);
      await new Promise((r) => setTimeout(r, 0)); // Keep phone UI responsive & Cancel clickable
    }
    setExportProgress(true, 96, "Packaging .zip…");
    await new Promise((r) => setTimeout(r, 0));
    const zipBlob = buildZip(files);
    const zipName = `${opts.prefix}${opts.matte.pass === "matte" ? "_matte" : ""}_${opts.start}-${opts.end}.zip`;
    downloadBlob(zipBlob, zipName);
    toast(`Exported ${files.length} PNG frame(s) to ${zipName}`, "success");
  } catch (err) {
    toast(err.message || "Export failed", "error");
  } finally {
    off.width = 1; off.height = 1;
    setExportProgress(false);
    S.exportAbort = false;
  }
}

async function exportCurrentFramePng() {
  if (S.exporting) return;
  const opts = getExportSettings();
  opts.targets = getExportTargets(opts.scope);
  if (!opts.targets.length) return toast("Add a character and load a front head sheet first", "error");
  const off = document.createElement("canvas");
  try {
    await preloadExportAssets(opts.targets);
    const f = Math.round(S.t);
    warnOpaque(opts);
    const saved = [];
    for (const pass of passesOf(opts)) {
      renderExportFrame(off, f, opts, pass);
      const blob = await new Promise((res, rej) => off.toBlob((b) => b ? res(b) : rej(new Error("PNG encode failed")), "image/png"));
      const fname = frameName(opts, pass, f);
      downloadBlob(blob, fname);
      saved.push(fname);
    }
    toast(`Saved ${saved.join(" and ")}`, "success");
  } catch (err) {
    toast(err.message || "PNG export failed", "error");
  } finally {
    off.width = 1; off.height = 1;
  }
}

async function exportVideoWebm() {
  if (S.exporting) return;
  if (typeof MediaRecorder === "undefined") return toast("Video recording is not supported in this browser", "error");
  const opts = getExportSettings();
  opts.targets = getExportTargets(opts.scope);
  if (!opts.targets.length) return toast("Add a character and load a front head sheet first", "error");

  const mime = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]
    .find((m) => { try { return MediaRecorder.isTypeSupported(m); } catch (_) { return false; } }) || "";
  const total = Math.max(1, opts.end - opts.start + 1);
  const fps = Math.max(1, S.fps);
  const passes = passesOf(opts);
  const off = document.createElement("canvas");
  off.width = opts.w; off.height = opts.h;

  S.exportAbort = false;
  setExportProgress(true, 0, "Preparing video…");
  try {
    await preloadExportAssets(opts.targets);
    warnOpaque(opts);
    for (const [n, pass] of passes.entries()) {
      const stream = off.captureStream(fps);
      let rec = null;
      try {
        renderExportFrame(off, opts.start, opts, pass);
        rec = mime ? new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8e6 }) : new MediaRecorder(stream);
        const chunks = [];
        rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
        const stopped = new Promise((res) => { rec.onstop = res; });
        rec.start(100);
        const t0 = performance.now();
        for (let i = 0; i < total; i++) {
          if (S.exportAbort) break;
          renderExportFrame(off, opts.start + i, opts, pass);
          setExportProgress(true, ((n + (i + 1) / total) / passes.length) * 98, `Recording ${pass} frame ${i + 1} / ${total}`);
          // wait until this frame's slot ends, so slow drawing does not stretch the video
          await new Promise((r) => setTimeout(r, Math.max(0, t0 + (i + 1) * 1000 / fps - performance.now())));
        }
        if (rec.state === "recording") rec.stop();
        await stopped;
        if (S.exportAbort) { toast("Video export cancelled", ""); return; }
        if (!chunks.length) throw new Error("Video capture produced no data");
        const name = `${opts.prefix}${pass === "matte" ? "_matte" : ""}_${opts.start}-${opts.end}.webm`;
        downloadBlob(new Blob(chunks, { type: mime || "video/webm" }), name);
        toast(`Exported ${name}`, "success");
      } finally {
        try { if (rec && rec.state === "recording") rec.stop(); } catch (_) {}
        for (const tr of stream.getTracks()) try { tr.stop(); } catch (_) {}
      }
    }
  } catch (err) {
    toast(err.message || "Video export failed", "error");
  } finally {
    off.width = 1; off.height = 1;
    setExportProgress(false);
    S.exportAbort = false;
  }
}

/* ---------- drawing ---------- */
function drawStage() {
  const cv = $("stage"), ctx = cv.getContext("2d");
  fit(cv, ctx);
  const W = cv.clientWidth, H = cv.clientHeight;
  ctx.clearRect(0, 0, W, H);
  const ch = curChar(), hd = curHead();
  const ready = !!(hd && hd.front);
  $("hint").style.display = ready ? "none" : "grid";
  if (!ready) return;
  if (S.mattePreview) return drawMattePreview(ctx, W, H);
  if (S.onion && !S.playing && !S.drag && !S.nodder) {
    const prev = lastKeyBefore(ch, S.t), next = firstKeyAfter(ch, S.t);
    if (prev) paintHead(ctx, hd, ch, prev, 0.22, W, H, false);
    if (next) paintHead(ctx, hd, ch, next, 0.22, W, H, false);
  }
  paintHead(ctx, hd, ch, currentPose(), 1, W, H, true);
}

let _matteCv = null;
/** Exactly the matte that would be exported, scaled to fit the stage. */
function drawMattePreview(ctx, W, H) {
  const opts = getExportSettings();
  opts.targets = getExportTargets(opts.scope);
  if (!opts.targets.length) return;
  if (!_matteCv) _matteCv = document.createElement("canvas");
  const pose = S.drag || S.nodder ? currentPose() : null;
  renderExportFrame(_matteCv, Math.round(S.t), opts, "matte", pose);
  const k = Math.min(W / opts.w, H / opts.h);
  ctx.drawImage(_matteCv, (W - opts.w * k) / 2, (H - opts.h * k) / 2, opts.w * k, opts.h * k);
}

function drawBall(pose) {
  const cv = $("ball"), ctx = cv.getContext("2d");
  fit(cv, ctx);
  const W = cv.clientWidth, H = cv.clientHeight;
  ctx.clearRect(0, 0, W, H);
  const R = Math.min(W, H) * 0.36, cx = W / 2, cy = H * 0.46;
  const th = pose.yaw * Math.PI / 2, ph = pose.pitch * Math.PI / 2;
  const neckW = R * 0.44 * Math.max(0.2, Math.abs(Math.cos(th)));
  ctx.fillStyle = "#2b3140";
  ctx.fillRect(cx - neckW / 2, cy + R * 0.7, neckW, H * 0.2);
  const g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
  g.addColorStop(0, pose.back ? "#9a88c9" : "#dfe6f5");
  g.addColorStop(1, pose.back ? "#3a3350" : "#4a5870");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  const fx = Math.sin(th) * Math.cos(ph), fy = -Math.sin(ph), z = Math.cos(th) * Math.cos(ph);
  const px = cx + fx * R * 0.75, py = cy + fy * R * 0.75;
  ctx.fillStyle = pose.back ? "#b98cff" : z >= 0 ? "#7bdcb5" : "#ffb86b";
  ctx.beginPath(); ctx.arc(px, py, R * 0.22 * (0.5 + 0.5 * Math.abs(z)), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
}

function drawTimeline() {
  const cv = $("tl"), sc = $("tlScroll"), ctx = cv.getContext("2d");
  const ch = curChar();
  const ppf = S.ppf;
  const maxT = Math.max(120, maxFrame(ch) + 60);
  const w = Math.max(sc.clientWidth, Math.ceil(maxT * ppf) + 40), h = 150, view = sc.clientWidth;
  $("tlSpace").style.width = w + "px";
  cv.style.width = view + "px";
  cv.style.height = h + "px";
  fit(cv, ctx);
  const left = sc.scrollLeft;
  ctx.clearRect(0, 0, view, h);
  ctx.fillStyle = "#161a22"; ctx.fillRect(0, 0, view, h);
  ctx.save();
  ctx.translate(-left, 0);
  const step = ppf < 3 ? 24 : ppf < 6 ? 12 : ppf < 12 ? 6 : 2;
  ctx.font = "10px sans-serif"; ctx.fillStyle = "#9aa4b8"; ctx.strokeStyle = "#2c3443";
  for (let f = Math.max(0, Math.floor(left / ppf / step) * step); f <= maxT && f * ppf <= left + view; f += step) {
    const x = f * ppf;
    ctx.beginPath(); ctx.moveTo(x + 0.5, 14); ctx.lineTo(x + 0.5, h); ctx.stroke();
    const lab = S.frames ? String(f) : (f / S.fps).toFixed(1) + "s";
    ctx.fillText(lab, x + 3, 10);
  }
  const rowY = { keys: 26, blink: 66, lips: 96 };
  ctx.fillStyle = "#7d879b"; ctx.fillText("pose", left + 2, rowY.keys + 10); ctx.fillText("blink", left + 2, rowY.blink + 10); ctx.fillText("lips", left + 2, rowY.lips + 10);
  if (ch) {
    ctx.fillStyle = "#3c8f73";
    for (const b of ch.blinks) ctx.fillRect(b.t * ppf, rowY.blink, Math.max(3, b.len * ppf), 18);
    for (const c of ch.lips) {
      const x = c.t * ppf;
      ctx.fillStyle = "#e0b75c";
      ctx.fillRect(x, rowY.lips + 2, 2, 22);
      ctx.fillText(c.shape, x + 4, rowY.lips + 14);
    }
    for (const k of ch.keys) {
      const x = k.t * ppf, y = rowY.keys + 10;
      ctx.fillStyle = k.back ? "#b98cff" : "#7bdcb5";
      ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 6, y); ctx.lineTo(x, y + 6); ctx.lineTo(x - 6, y); ctx.closePath(); ctx.fill();
    }
  }
  ctx.fillStyle = "#ff5d8f";
  ctx.fillRect(S.t * ppf - 1, 0, 2, h);
  ctx.restore();
}
/** Keeps the playhead on screen while playing or stepping. */
function followPlayhead() {
  const sc = $("tlScroll"), x = S.t * S.ppf;
  if (x < sc.scrollLeft || x > sc.scrollLeft + sc.clientWidth - 24) sc.scrollLeft = Math.max(0, x - 40);
}

function drawSheet() {
  const cv = $("sheetCv"), ctx = cv.getContext("2d");
  fit(cv, ctx);
  const W = cv.clientWidth, H = cv.clientHeight;
  ctx.clearRect(0, 0, W, H);
  const hd = curHead();
  S.view = null;
  if (!hd || !hd.front) return;
  const im = getImg(hd.front.src);
  if (!im.naturalWidth) return;
  const IW = im.naturalWidth, IH = im.naturalHeight;
  const s = Math.min(W / IW, H / IH);
  const dw = IW * s, dh = IH * s, ox = (W - dw) / 2, oy = (H - dh) / 2;
  S.view = { ox, oy, dw, dh };
  ctx.drawImage(im, ox, oy, dw, dh);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#ffd54a";
  if (hd.type === "grid9") {
    for (const i of [1, 2]) {
      ctx.beginPath(); ctx.moveTo(ox + hd.xs[i] * dw, oy); ctx.lineTo(ox + hd.xs[i] * dw, oy + dh); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ox, oy + hd.ys[i] * dh); ctx.lineTo(ox + dw, oy + hd.ys[i] * dh); ctx.stroke();
    }
  } else {
    const n = cellCount(hd);
    for (let i = 1; i < n; i++) {
      ctx.beginPath();
      if (hd.type === "strip-h") { const x = ox + (i / n) * dw; ctx.moveTo(x, oy); ctx.lineTo(x, oy + dh); }
      else if (hd.type === "strip-v") { const y = oy + (i / n) * dh; ctx.moveTo(ox, y); ctx.lineTo(ox + dw, y); }
      ctx.stroke();
    }
  }
  if (S.sheetMode === "crop") {
    const r = cellRect(hd, S.cropCell, IW, IH);
    ctx.strokeStyle = "#7bdcb5"; ctx.lineWidth = 3;
    ctx.strokeRect(ox + r.sx * s, oy + r.sy * s, r.sw * s, r.sh * s);
  }
}

function drawCrop() {
  const cv = $("cropCv"), ctx = cv.getContext("2d");
  fit(cv, ctx);
  const W = cv.clientWidth, H = cv.clientHeight;
  ctx.clearRect(0, 0, W, H);
  const hd = curHead();
  S.cropView = null;
  const note = $("cropNote");
  if (!hd || !hd.front) { note.textContent = ""; return; }
  const im = getImg(hd.front.src);
  if (!im.naturalWidth) return;
  const r = cellRect(hd, S.cropCell, im.naturalWidth, im.naturalHeight);
  const s = Math.min(W / r.sw, H / r.sh), dw = r.sw * s, dh = r.sh * s, ox = (W - dw) / 2, oy = (H - dh) / 2;
  ctx.drawImage(im, r.sx, r.sy, r.sw, r.sh, ox, oy, dw, dh);
  S.cropView = { ox, oy, dw, dh };
  const cen = hd.cen[S.cropCell] || { x: 0.5, y: 0.5 };
  const x = ox + cen.x * dw, y = oy + cen.y * dh;
  ctx.strokeStyle = "#ff5d8f"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(x, oy); ctx.lineTo(x, oy + dh); ctx.moveTo(ox, y); ctx.lineTo(ox + dw, y); ctx.stroke();
  note.textContent = `Cell ${S.cropCell + 1} of ${cellCount(hd)}. ` +
    (S.sheetMode === "crop" ? "Drag on this picture to set the centre crosshair." : "Choose the 9-crop tool, then tap a cell on the sheet.");
}

/* ---------- lists and inputs ---------- */
function mkBtn(label, on) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "btn";
  b.textContent = label;
  b.setAttribute("aria-pressed", on ? "true" : "false");
  return b;
}
function renderLists() {
  const cl = $("charList");
  cl.innerHTML = "";
  for (const c of S.chars) {
    const b = mkBtn(`${c.name} (${c.heads.length})`, c.id === S.selChar);
    b.onclick = () => { S.selChar = c.id; S.selHead = c.heads[0] ? c.heads[0].id : null; S.cropCell = 0; syncInputs(); render(); };
    cl.appendChild(b);
  }
  const hl = $("headList");
  hl.innerHTML = "";
  const c = curChar();
  for (const h of c ? c.heads : []) {
    const b = mkBtn(`${h.name} · ${TYPE_NAME[h.type]}`, h.id === S.selHead);
    b.onclick = () => { S.selHead = h.id; S.cropCell = 0; syncInputs(); render(); };
    hl.appendChild(b);
  }
}
function syncWarp() {
  const hd = curHead();
  const ws = $("warpShape").value;
  const wp = hd ? hd.warp[ws] || {} : {};
  for (const k of WARP_KEYS) $("w" + k).value = wp[k] || 0;
}
function syncFinishUI() {
  const ch = curChar();
  const f = ensureCharFinish(ch);
  $("finCharNote").textContent = ch
    ? `Adjusting finishing look for ${ch.name} (applied on stage and export).`
    : "Add a character to adjust its finishing look.";
  $("finBright").value = f.brightness;
  $("valFinBright").textContent = `${f.brightness.toFixed(2)}×`;
  $("finContrast").value = f.contrast;
  $("valFinContrast").textContent = `${f.contrast.toFixed(2)}×`;
  $("finSat").value = f.saturation;
  $("valFinSat").textContent = `${f.saturation.toFixed(2)}×`;
  $("finTint").value = f.tint;
  $("finTintAmt").value = f.tintAmt;
  $("valFinTintAmt").textContent = `${Math.round(f.tintAmt * 100)}%`;
}
function syncExportUI() {
  const bgSolid = $("expBgMode").value === "solid";
  $("expBgColorWrap").hidden = !bgSolid;
  $("expCustomRes").hidden = $("expRes").value !== "custom";
  syncFinishUI();
}
function syncInputs() {
  const ch = curChar(), hd = curHead();
  const set = (id, v) => {
    const el = $(id);
    if (!el) return;
    if (el.type === "checkbox") el.checked = !!v; else el.value = v;
  };
  if (hd) {
    set("stripCount", hd.strip.count); set("stripCentre", hd.strip.centre);
    set("stopLo", hd.strip.lo); set("stopHi", hd.strip.hi);
    set("mouthX", hd.mouth.x); set("mouthY", hd.mouth.y); set("mouthScale", hd.mouth.scale); set("mouthMove", hd.mouth.move);
    set("lipAlone", hd.lipAlone); set("backMode", hd.backMode); set("backX", hd.backMouth.x); set("backY", hd.backMouth.y);
    set("eyeX", hd.eye.x); set("eyeY", hd.eye.y); set("eyeW", hd.eye.w); set("eyeH", hd.eye.h);
    set("eyeAx", hd.eye.ax); set("eyeMirror", hd.eye.mirror); set("eyeSkin", hd.eye.skin);
    set("headType", hd.type);
    set("keyOn", hd.key.on); set("keyColour", hd.key.colour); set("keyTol", hd.key.tol);
    $("valKeyTol").textContent = hd.key.tol;
    syncWarp();
  }
  set("blinkLen", S.blinkLen); set("onion", S.onion); set("loopOn", S.loop); set("fps", S.fps);
  $("projName").value = S.name;
  $("toolLines").setAttribute("aria-pressed", S.sheetMode === "lines" ? "true" : "false");
  $("toolCrop").setAttribute("aria-pressed", S.sheetMode === "crop" ? "true" : "false");
  $("btnBack").setAttribute("aria-pressed", S.backNow ? "true" : "false");
  const bt = $("btnTime").querySelector("span");
  if (bt) bt.textContent = S.frames ? "Frames" : "Seconds";
  $("lipNote").textContent = ch ? (ch.lips.length ? `${ch.lips.length} lip cues on ${ch.name}` : "No lip file loaded for this character.") : "";
  $("mouthNote").textContent = $("mouthMode").value === "png"
    ? `Floating PNG set: ${Object.keys(S.mouthPng).length} of ${SHAPES.length} shapes loaded.`
    : "Built-in SVG library v1 (ten shapes).";
  syncExportUI();
  syncMatteUI();
  renderLists();
}
function updateTime() {
  $("btnBack").setAttribute("aria-pressed", S.backNow ? "true" : "false");
  $("time").textContent = S.frames ? `${Math.floor(S.t)} f` : `${(S.t / S.fps).toFixed(2)} s`;
  const bp = $("btnPlay");
  const icon = S.playing ? (ICONS.pause || "") : (ICONS.play || "");
  const label = S.playing ? "Pause" : "Play";
  if (bp.dataset.state !== label) {
    bp.dataset.state = label;
    bp.innerHTML = `${icon}<span>${label}</span>`;
  }
}
function render() {
  drawStage();
  drawBall(currentPose());
  if (!scrubbing && !pinch) followPlayhead();
  drawTimeline();
  drawSheet();
  drawCrop();
  updateTime();
}

/* ---------- sheet editing ---------- */
function autoGrid(hd) {
  if (!hd.front) return toast("Load the front sheet first", "error");
  const im = sheetImage(hd, hd.front, false);
  if (!im.naturalWidth) return toast("Sheet still loading", "error");
  const W = im.naturalWidth, H = im.naturalHeight;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const cx = cv.getContext("2d");
  cx.drawImage(im, 0, 0);
  const d = cx.getImageData(0, 0, W, H).data;
  const colOcc = new Float64Array(W), rowOcc = new Float64Array(H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (d[(y * W + x) * 4 + 3] > 8) { colOcc[x]++; rowOcc[y]++; }
  }
  const find = (occ, n, f, full) => {
    const lo = Math.max(1, Math.round((f - 0.12) * n)), hi = Math.min(n - 2, Math.round((f + 0.12) * n));
    let best = -1, bv = Infinity;
    for (let i = lo; i <= hi; i++) if (occ[i] < bv) { bv = occ[i]; best = i; }
    return bv > 0.9 * full ? -1 : best;
  };
  let found = 0;
  const xs = [0, 1 / 3, 2 / 3, 1], ys = [0, 1 / 3, 2 / 3, 1];
  for (const i of [1, 2]) {
    const px = find(colOcc, W, i / 3, H);
    if (px >= 0) { xs[i] = px / W; found++; }
    const py = find(rowOcc, H, i / 3, W);
    if (py >= 0) { ys[i] = py / H; found++; }
  }
  hd.xs = xs; hd.ys = ys;
  toast(found ? `Found ${found} gutter line(s)` : "No gutters found (opaque sheet); kept equal thirds", found ? "success" : "");
  render();
}
function resetGrid(hd) { hd.xs = [0, 1 / 3, 2 / 3, 1]; hd.ys = [0, 1 / 3, 2 / 3, 1]; render(); }

/* ---------- wiring ---------- */
const bind = (id, fn, evt) => {
  const el = $(id);
  if (!el) return;
  const on = () => {
    const v = el.type === "checkbox" ? el.checked : el.type === "number" || el.type === "range" ? parseFloat(el.value) : el.value;
    if (typeof v === "number" && Number.isNaN(v)) return;
    fn(v);
    render();
  };
  el.addEventListener(evt || "input", on);
  if (!evt) el.addEventListener("change", on);
};
const num = (v, a, b) => clamp(Number.isFinite(v) ? v : a, a, b);

// Tabs
document.querySelectorAll("#tabs button").forEach((b) => {
  b.addEventListener("click", () => {
    if (b.disabled) return;
    S.sel = b.dataset.panel;
    document.querySelectorAll("#tabs button").forEach((x) => x.setAttribute("aria-selected", x === b ? "true" : "false"));
    document.querySelectorAll(".pbody > section").forEach((s) => { s.hidden = s.dataset.sec !== S.sel; });
    if (S.sel === "export") syncExportUI();
    $("app").classList.add("panel-open");
  });
});
document.querySelector('#tabs button[data-panel="chars"]').click();
$("app").classList.remove("panel-open");
$("btnPanel").onclick = () => $("app").classList.toggle("panel-open");

// Characters and heads
$("addChar").onclick = () => {
  const name = $("charName").value.trim() || `Character ${S.chars.length + 1}`;
  const c = { id: uid(), name, heads: [], keys: [], lips: [], blinks: [], finish: DEFAULT_FINISH() };
  S.chars.push(c);
  S.selChar = c.id; S.selHead = null;
  $("charName").value = "";
  syncInputs();
  render();
};
$("delChar").onclick = () => {
  if (!curChar() || !confirm(`Remove ${curChar().name} and everything on it?`)) return;
  S.chars = S.chars.filter((c) => c.id !== S.selChar);
  S.selChar = S.chars[0] ? S.chars[0].id : null;
  S.selHead = curChar() && curChar().heads[0] ? curChar().heads[0].id : null;
  syncInputs();
  render();
};
$("addHead").onclick = () => {
  const c = curChar();
  if (!c) return toast("Add a character first", "error");
  const type = $("headType").value;
  const h = newHead(type, `${TYPE_NAME[type]} ${c.heads.length + 1}`);
  c.heads.push(h);
  S.selHead = h.id;
  syncInputs();
  render();
};
$("delHead").onclick = () => {
  const c = curChar();
  if (!c || !curHead() || !confirm(`Remove the head "${curHead().name}"?`)) return;
  c.heads = c.heads.filter((h) => h.id !== S.selHead);
  S.selHead = c.heads[0] ? c.heads[0].id : null;
  syncInputs();
  render();
};
$("headType").addEventListener("change", () => {
  const h = curHead();
  if (h) { h.type = $("headType").value; S.cropCell = 0; }
  render();
});
const loadSheetInto = (key) => {
  const h = curHead();
  if (!h) return toast("Add a head first", "error");
  pickFile("image/*", false, async (files) => {
    h[key] = { src: await readDataURL(files[0]) };
    S.cropCell = 0;
    toast(`${key === "front" ? "Front" : "Back"} sheet loaded`, "success");
    render();
  });
};
$("loadSheet").onclick = () => loadSheetInto("front");
$("loadBack").onclick = () => loadSheetInto("back");
$("autoGrid").onclick = () => { const h = curHead(); if (h) autoGrid(h); else toast("Add a head first", "error"); };
$("resetGrid").onclick = () => { const h = curHead(); if (h) resetGrid(h); };
$("toolLines").onclick = () => { S.sheetMode = "lines"; syncInputs(); render(); };
$("toolCrop").onclick = () => { S.sheetMode = "crop"; syncInputs(); render(); };

bind("stripCount", (v) => { const h = curHead(); if (!h) return; h.strip.count = num(Math.round(v), 1, 15); h.strip.centre = clamp(h.strip.centre, 0, h.strip.count - 1); });
bind("stripCentre", (v) => { const h = curHead(); if (h) h.strip.centre = num(Math.round(v), 0, Math.max(0, h.strip.count - 1)); });
bind("stopLo", (v) => { const h = curHead(); if (h) h.strip.lo = num(v, -1, 0); });
bind("stopHi", (v) => { const h = curHead(); if (h) h.strip.hi = num(v, 0, 1); });

// Sheet pointer editing (generous 18px touch hitbox)
const sheetCv = $("sheetCv");
sheetCv.addEventListener("pointerdown", (e) => {
  const hd = curHead();
  if (!hd || !hd.front || !S.view) return;
  const r = sheetCv.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top, v = S.view;
  const nx = (x - v.ox) / v.dw, ny = (y - v.oy) / v.dh;
  if (S.sheetMode === "lines") {
    if (hd.type !== "grid9") return;
    let best = null, bd = 18;
    for (const i of [1, 2]) {
      const dxp = Math.abs(x - (v.ox + hd.xs[i] * v.dw));
      if (dxp < bd) { bd = dxp; best = { axis: "x", i }; }
      const dyp = Math.abs(y - (v.oy + hd.ys[i] * v.dh));
      if (dyp < bd) { bd = dyp; best = { axis: "y", i }; }
    }
    S.lineDrag = best;
    if (best) sheetCv.setPointerCapture(e.pointerId);
  } else {
    const idx = cellIndexAt(hd, nx, ny);
    if (idx >= 0) { S.cropCell = idx; render(); }
  }
});
sheetCv.addEventListener("pointermove", (e) => {
  if (!S.lineDrag || !S.view) return;
  const hd = curHead();
  const r = sheetCv.getBoundingClientRect(), v = S.view;
  const arr = S.lineDrag.axis === "x" ? hd.xs : hd.ys;
  const p = S.lineDrag.axis === "x" ? (e.clientX - r.left - v.ox) / v.dw : (e.clientY - r.top - v.oy) / v.dh;
  const i = S.lineDrag.i;
  arr[i] = clamp(p, arr[i - 1] + 0.02, arr[i + 1] - 0.02);
  render();
});
const endLineDrag = () => { S.lineDrag = null; };
sheetCv.addEventListener("pointerup", endLineDrag);
sheetCv.addEventListener("pointercancel", endLineDrag);

const cropCv = $("cropCv");
const cropSet = (e) => {
  const hd = curHead(), v = S.cropView;
  if (!hd || !v || S.sheetMode !== "crop") return;
  const r = cropCv.getBoundingClientRect();
  hd.cen[S.cropCell] = { x: clamp((e.clientX - r.left - v.ox) / v.dw, 0, 1), y: clamp((e.clientY - r.top - v.oy) / v.dh, 0, 1) };
  render();
};
cropCv.addEventListener("pointerdown", (e) => { S.cropDrag = true; cropCv.setPointerCapture(e.pointerId); cropSet(e); });
cropCv.addEventListener("pointermove", (e) => { if (S.cropDrag) cropSet(e); });
const endCropDrag = () => { S.cropDrag = false; };
cropCv.addEventListener("pointerup", endCropDrag);
cropCv.addEventListener("pointercancel", endCropDrag);

// Mouth
bind("mouthMode", () => {});
$("mouthMode").addEventListener("change", () => { syncInputs(); render(); });
$("loadMouth").onclick = () => {
  pickFile("image/*", true, async (files) => {
    let n = 0;
    for (const f of files) {
      const base = f.name.replace(/\.[^.]+$/, "");
      const hit = SHAPES.find((s) => s.toLowerCase() === base.toLowerCase());
      if (!hit) continue;
      S.mouthPng[hit] = await readDataURL(f);
      n++;
    }
    toast(n ? `Loaded ${n} mouth shape(s)` : "No file names matched the shapes (AI, E, O, ...)", n ? "success" : "error");
    syncInputs();
    render();
  });
};
bind("mouthX", (v) => { const h = curHead(); if (h) h.mouth.x = v; });
bind("mouthY", (v) => { const h = curHead(); if (h) h.mouth.y = v; });
bind("mouthScale", (v) => { const h = curHead(); if (h) h.mouth.scale = num(v, 0.1, 4); });
bind("mouthMove", (v) => { const h = curHead(); if (h) h.mouth.move = num(v, 0, 1); });
bind("lipAlone", (v) => { const h = curHead(); if (h) h.lipAlone = v; }, "change");
bind("backMode", (v) => { const h = curHead(); if (h) h.backMode = v; }, "change");
bind("backX", (v) => { const h = curHead(); if (h) h.backMouth.x = v; });
bind("backY", (v) => { const h = curHead(); if (h) h.backMouth.y = v; });

// Warp
$("warpShape").addEventListener("change", () => { syncWarp(); render(); });
for (const k of WARP_KEYS) {
  bind("w" + k, (v) => {
    const h = curHead();
    if (!h) return;
    const ws = $("warpShape").value;
    h.warp[ws] = h.warp[ws] || {};
    h.warp[ws][k] = v;
    if ($("wSym").checked) {
      const m = WARP_MIRROR[k];
      h.warp[ws][m] = k.endsWith("x") ? -v : v;
      if ($("w" + m)) $("w" + m).value = h.warp[ws][m];
    }
  });
}

// Blink
bind("eyeX", (v) => { const h = curHead(); if (h) h.eye.x = v; });
bind("eyeY", (v) => { const h = curHead(); if (h) h.eye.y = v; });
bind("eyeW", (v) => { const h = curHead(); if (h) h.eye.w = num(v, 0.01, 1); });
bind("eyeH", (v) => { const h = curHead(); if (h) h.eye.h = num(v, 0.01, 1); });
bind("eyeAx", (v) => { const h = curHead(); if (h) h.eye.ax = v; });
bind("eyeMirror", (v) => { const h = curHead(); if (h) h.eye.mirror = v; }, "change");
bind("eyeSkin", (v) => { const h = curHead(); if (h) h.eye.skin = v; });
bind("blinkLen", (v) => { S.blinkLen = num(Math.round(v), 2, 30); });
$("addBlink").onclick = () => {
  const c = curChar();
  if (!c) return toast("Add a character first", "error");
  c.blinks.push({ t: Math.round(S.t), len: S.blinkLen });
  c.blinks.sort((a, b) => a.t - b.t);
  render();
};
$("clearBlinks").onclick = () => { const c = curChar(); if (c) c.blinks = []; render(); };

// Lips
$("loadLips").onclick = () => {
  const c = curChar();
  if (!c) return toast("Add a character first", "error");
  pickFile(".dat,.txt,.tsv,.csv", false, async (files) => {
    const cues = parseLips(await files[0].text(), S.fps);
    if (!cues.length) return toast("No lip cues found in that file", "error");
    c.lips = cues;
    toast(`Imported ${cues.length} lip cues`, "success");
    syncInputs();
    render();
  });
};
$("clearLips").onclick = () => { const c = curChar(); if (c) c.lips = []; syncInputs(); render(); };
bind("onion", (v) => { S.onion = v; }, "change");
const nod = (axis) => { S.nodder = { axis, t0: performance.now() }; };
$("nodNo").onclick = () => nod("yaw");
$("nodYes").onclick = () => nod("pitch");

// Per-character finishing + Export
bind("finBright", (v) => { const c = curChar(); if (c) { ensureCharFinish(c).brightness = num(v, 0.4, 1.8); syncFinishUI(); } });
bind("finContrast", (v) => { const c = curChar(); if (c) { ensureCharFinish(c).contrast = num(v, 0.4, 1.8); syncFinishUI(); } });
bind("finSat", (v) => { const c = curChar(); if (c) { ensureCharFinish(c).saturation = num(v, 0, 2); syncFinishUI(); } });
bind("finTint", (v) => { const c = curChar(); if (c) { ensureCharFinish(c).tint = v; } });
bind("finTintAmt", (v) => { const c = curChar(); if (c) { ensureCharFinish(c).tintAmt = num(v, 0, 0.6); syncFinishUI(); } });
$("btnFinReset").onclick = () => {
  const c = curChar();
  if (!c) return;
  c.finish = DEFAULT_FINISH();
  syncFinishUI();
  render();
};
$("expBgMode").addEventListener("change", syncExportUI);
$("expRes").addEventListener("change", syncExportUI);
document.querySelectorAll(".swatch[data-bg]").forEach((sw) => {
  sw.addEventListener("click", () => {
    $("expBgColor").value = sw.dataset.bg;
    $("expBgMode").value = "solid";
    syncExportUI();
  });
});
$("expUseRange").onclick = () => {
  $("expStart").value = 0;
  $("expEnd").value = $("expScope").value === "all" ? maxProjectFrame() : maxFrame(curChar());
};
$("exportBtn").onclick = exportPngSequenceZip;
$("exportFrameBtn").onclick = exportCurrentFramePng;
$("exportWebmBtn").onclick = exportVideoWebm;
$("btnExpCancel").onclick = () => { S.exportAbort = true; };

// Transport
bind("loopOn", (v) => { S.loop = v; }, "change");
bind("fps", (v) => { S.fps = parseInt(v, 10) || 24; }, "change");
$("btnTime").onclick = () => { S.frames = !S.frames; syncInputs(); render(); };
const togglePlay = () => { S.playing = !S.playing; if (S.playing && S.t >= maxFrame(curChar())) S.t = 0; render(); };
$("btnPlay").onclick = togglePlay;
$("btnStop").onclick = () => { S.playing = false; S.t = 0; render(); };
$("btnPrevKey").onclick = () => {
  const ch = curChar(); if (!ch) return;
  const ts = ch.keys.map((k) => k.t).filter((t) => t < S.t - 0.001);
  if (ts.length) S.t = Math.max(...ts);
  render();
};
$("btnNextKey").onclick = () => {
  const ch = curChar(); if (!ch) return;
  const ts = ch.keys.map((k) => k.t).filter((t) => t > S.t + 0.001);
  if (ts.length) S.t = Math.min(...ts);
  render();
};
$("btnAddKey").onclick = () => {
  const ch = curChar(); if (!ch) return toast("Add a character first", "error");
  const p = currentPose();
  upsertKey(ch, S.t, { yaw: p.yaw, pitch: p.pitch, back: S.backNow });
  render();
};
$("btnDelKey").onclick = () => {
  const ch = curChar(); if (!ch) return;
  const t = Math.round(S.t);
  ch.keys = ch.keys.filter((k) => k.t !== t);
  render();
};
$("btnBack").onclick = () => {
  const ch = curChar();
  S.backNow = !S.backNow;
  if (ch && !S.playing) { const p = poseAt(ch, S.t); upsertKey(ch, S.t, { yaw: p.yaw, pitch: p.pitch, back: S.backNow }); }
  syncInputs();
  render();
};

// Ball controller
const ball = $("ball");
const ballSet = (e) => {
  const r = ball.getBoundingClientRect();
  const W = r.width, H = r.height;
  const R = Math.min(W, H) * 0.36, cx = W / 2, cy = H * 0.46;
  const x = e.clientX - r.left, y = e.clientY - r.top;
  S.drag = { yaw: r3(clamp((x - cx) / R, -1, 1)), pitch: r3(clamp(-(y - cy) / R, -1, 1)), back: S.backNow };
  render();
};
ball.addEventListener("pointerdown", (e) => { S.ballDrag = true; ball.setPointerCapture(e.pointerId); ballSet(e); });
ball.addEventListener("pointermove", (e) => { if (S.ballDrag) ballSet(e); });
const endBallDrag = () => {
  if (!S.ballDrag) return;
  S.ballDrag = false;
  const d = S.drag;
  S.drag = null;
  const ch = curChar();
  if (ch && d) upsertKey(ch, S.t, d);
  render();
};
ball.addEventListener("pointerup", endBallDrag);
ball.addEventListener("pointercancel", endBallDrag);

// Timeline: one finger scrubs, two fingers pan and zoom
const tl = $("tl"), tlSc = $("tlScroll");
const tlPts = new Map();
const tlX = (e) => e.clientX - tl.getBoundingClientRect().left;
const scrubAt = (e) => {
  const x = tlX(e);
  if (x > tlSc.clientWidth - 16) tlSc.scrollLeft += 12;
  else if (x < 16) tlSc.scrollLeft -= 12;
  S.t = Math.max(0, Math.round((x + tlSc.scrollLeft) / S.ppf));
  S.playing = false;
  render();
};
tl.addEventListener("pointerdown", (e) => {
  tlPts.set(e.pointerId, tlX(e));
  tl.setPointerCapture(e.pointerId);
  if (tlPts.size === 2) {
    scrubbing = false;
    const [p, q] = [...tlPts.values()];
    pinch = { d: Math.max(20, Math.abs(p - q)), ppf: S.ppf, frame: (tlSc.scrollLeft + (p + q) / 2) / S.ppf };
  } else { scrubbing = true; scrubAt(e); }
});
tl.addEventListener("pointermove", (e) => {
  if (!tlPts.has(e.pointerId)) return;
  tlPts.set(e.pointerId, tlX(e));
  if (pinch && tlPts.size === 2) {
    const [p, q] = [...tlPts.values()];
    S.ppf = clamp(pinch.ppf * Math.max(20, Math.abs(p - q)) / pinch.d, 0.5, 40);
    drawTimeline();
    tlSc.scrollLeft = pinch.frame * S.ppf - (p + q) / 2;
    drawTimeline();
  } else if (scrubbing) scrubAt(e);
});
const endScrub = (e) => { tlPts.delete(e.pointerId); scrubbing = false; if (!tlPts.size) pinch = null; };
tl.addEventListener("pointerup", endScrub);
tl.addEventListener("pointercancel", endScrub);
tlSc.addEventListener("scroll", () => drawTimeline());
tlSc.addEventListener("wheel", (e) => {
  if (!e.ctrlKey && !e.altKey) return;
  e.preventDefault();
  S.ppf = clamp(S.ppf * (e.deltaY < 0 ? 1.15 : 0.87), 0.5, 40);
  render();
}, { passive: false });

// Project save and open
$("projName").addEventListener("input", (e) => { S.name = e.target.value || "Untitled head"; });
const serialize = () => JSON.stringify({
  format: "head-studio", version: 1, name: S.name, fps: S.fps, blinkLen: S.blinkLen,
  mouthPng: S.mouthPng, selChar: S.selChar, selHead: S.selHead, matte: S.matte, chars: S.chars,
});
/* A project file is input from outside: keep known fields, right types, and embedded pictures only. */
const isNum = (v, d) => (Number.isFinite(+v) ? +v : d);
const isText = (v, d) => (typeof v === "string" ? v : d);
const picture = (v) => (typeof v === "string" && v.startsWith("data:image/") ? v : null);
const shaped = (def, v) => { // same keys as the default, same types
  const o = { ...def };
  for (const k of Object.keys(def)) if (v && typeof v[k] === typeof def[k] && def[k] !== null && !Array.isArray(def[k]) && typeof def[k] !== "object" && (typeof v[k] !== "number" || Number.isFinite(v[k]))) o[k] = v[k];
  return o;
};
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
function cleanHead(h) {
  const d = newHead(TYPE_NAME[h.type] ? h.type : "static", "Head");
  const sheet = (x) => (x && picture(x.src) ? { src: x.src } : null);
  const out = shaped(d, h);
  out.type = d.type;
  out.front = sheet(h.front); out.back = sheet(h.back);
  for (const k of ["strip", "mouth", "backMouth", "eye", "key"]) out[k] = shaped(d[k], h[k]);
  out.strip.count = clamp(Math.round(out.strip.count), 1, 15);
  out.strip.centre = clamp(Math.round(out.strip.centre), 0, out.strip.count - 1);
  for (const k of ["xs", "ys"]) if (Array.isArray(h[k]) && h[k].length === 4 && h[k].every(Number.isFinite)) out[k] = h[k].slice();
  out.cen = Array.from({ length: Math.max(9, out.strip.count) }, (_, i) => (h.cen && h.cen[i] ? { x: isNum(h.cen[i].x, 0.5), y: isNum(h.cen[i].y, 0.5) } : null));
  out.warp = {};
  for (const s of SHAPES) if (h.warp && h.warp[s]) out.warp[s] = Object.fromEntries(WARP_KEYS.map((k) => [k, isNum(h.warp[s][k], 0)]));
  return out;
}
function loadProjectData(j) {
  if (!j || j.format !== "head-studio") throw new Error("Not a Head Studio project");
  S.name = isText(j.name, "Untitled head");
  S.fps = clamp(Math.round(isNum(j.fps, 24)), 1, 120);
  S.blinkLen = clamp(Math.round(isNum(j.blinkLen, 4)), 2, 30);
  S.mouthPng = {};
  for (const s of SHAPES) if (j.mouthPng && picture(j.mouthPng[s])) S.mouthPng[s] = j.mouthPng[s];
  S.matte = shaped({ pass: "colour", choke: 0, feather: 0, hard: false, level: 128, invert: false }, j.matte);
  S.chars = list(j.chars).map((c) => {
    const ch = {
      id: isText(c.id, uid()), name: isText(c.name, "Character"), heads: list(c.heads).map(cleanHead),
      keys: list(c.keys).map((k) => ({ t: Math.max(0, Math.round(isNum(k.t, 0))), yaw: clamp(isNum(k.yaw, 0), -1, 1), pitch: clamp(isNum(k.pitch, 0), -1, 1), back: !!k.back })).sort((a, b) => a.t - b.t),
      lips: list(c.lips).map((k) => ({ t: Math.round(isNum(k.t, 0)), shape: SHAPES.includes(k.shape) ? k.shape : "rest" })).sort((a, b) => a.t - b.t),
      blinks: list(c.blinks).map((k) => ({ t: Math.max(0, Math.round(isNum(k.t, 0))), len: clamp(Math.round(isNum(k.len, 4)), 2, 60) })),
      finish: c.finish && typeof c.finish === "object" ? { ...c.finish } : DEFAULT_FINISH(),
    };
    ensureCharFinish(ch);
    if (!/^#[0-9a-f]{6}$/i.test(ch.finish.tint)) ch.finish.tint = "#ffaa55";
    return ch;
  });
  S.selChar = S.chars.some((c) => c.id === j.selChar) ? j.selChar : (S.chars[0] ? S.chars[0].id : null);
  const c = curChar();
  S.selHead = c && c.heads.some((h) => h.id === j.selHead) ? j.selHead : (c && c.heads[0] ? c.heads[0].id : null);
  S.t = 0; S.playing = false; S.cropCell = 0;
  keyCache.clear();
  for (const ch of S.chars) for (const h of ch.heads) {
    if (h.front) getImg(h.front.src);
    if (h.back) getImg(h.back.src);
  }
  syncInputs();
  render();
}

// Autosave in IndexedDB, so a phone that drops the tab does not lose the work.
const idb = (mode, fn) => new Promise((resolve, reject) => {
  const open = indexedDB.open("head_studio", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("kv");
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction("kv", mode), req = fn(tx.objectStore("kv"));
    tx.oncomplete = () => { resolve(req.result); open.result.close(); };
    tx.onerror = () => reject(tx.error);
  };
});
let saveTimer = 0, saved = "", restored = false, warned = false;
async function autosave() {
  clearTimeout(saveTimer);
  if (!restored) return;
  const data = serialize();
  if (data === saved) return;
  try { await idb("readwrite", (st) => st.put(data, "autosave")); saved = data; }
  catch (_) { if (!warned) { warned = true; toast("This browser cannot autosave. Use Save project.", "error"); } }
}
const touched = () => { clearTimeout(saveTimer); saveTimer = setTimeout(autosave, 1200); };
for (const type of ["input", "change", "click", "pointerup"]) document.addEventListener(type, touched, true);
document.addEventListener("visibilitychange", () => { if (document.hidden) autosave(); });
async function restore() {
  try {
    const data = await idb("readonly", (st) => st.get("autosave"));
    if (data && !S.chars.length) { loadProjectData(JSON.parse(data)); saved = data; toast("Restored your last session.", "success"); }
  } catch (_) { /* nothing to restore */ }
  restored = true;
}

$("btnSave").onclick = () => {
  const fname = (S.name.replace(/[^A-Za-z0-9 _-]+/g, "").trim() || "head") + ".headstudio.json";
  downloadBlob(new Blob([serialize()], { type: "application/json" }), fname);
  toast("Project saved", "success");
};
$("btnOpen").onclick = () => pickFile(".json,application/json", false, async (files) => {
  try {
    loadProjectData(JSON.parse(await files[0].text()));
    touched();
    toast("Project opened", "success");
  } catch (err) {
    toast(err.message, "error");
  }
});
$("btnNew").onclick = () => {
  if (!confirm("Start a new empty project? Save first if you want to keep this one.")) return;
  loadProjectData({ format: "head-studio" });
  touched();
};

// Matte controls
function syncMatteUI() {
  const m = S.matte;
  $("expPass").value = m.pass; $("matChoke").value = m.choke; $("matFeather").value = m.feather;
  $("matHard").checked = m.hard; $("matLevel").value = m.level; $("matInvert").checked = m.invert; $("matPreview").checked = S.mattePreview;
  $("valChoke").textContent = m.choke > 0 ? `shrink ${m.choke} px` : m.choke < 0 ? `grow ${-m.choke} px` : "0 px";
  $("valFeather").textContent = `${m.feather} px`;
  $("valLevel").textContent = String(m.level);
  $("matLevelRow").hidden = !m.hard;
}
const matteBind = (id, fn, evt) => bind(id, (v) => { fn(v); syncMatteUI(); }, evt);
matteBind("expPass", (v) => { S.matte.pass = v; }, "change");
matteBind("matChoke", (v) => { S.matte.choke = num(Math.round(v), -20, 20); });
matteBind("matFeather", (v) => { S.matte.feather = num(Math.round(v), 0, 20); });
matteBind("matHard", (v) => { S.matte.hard = v; }, "change");
matteBind("matLevel", (v) => { S.matte.level = num(Math.round(v), 1, 254); });
matteBind("matInvert", (v) => { S.matte.invert = v; }, "change");
matteBind("matPreview", (v) => { S.mattePreview = v; }, "change");
for (const id of ["expScope", "expRes", "expW", "expH"]) $(id).addEventListener("change", () => render());

// Background removal for opaque sheets
bind("keyOn", (v) => { const h = curHead(); if (h) h.key.on = v; }, "change");
bind("keyColour", (v) => { const h = curHead(); if (h) h.key.colour = v; }, "change");
bind("keyTol", (v) => { const h = curHead(); if (h) h.key.tol = num(Math.round(v), 0, 128); $("valKeyTol").textContent = h ? h.key.tol : 24; }, "change");
$("keyPick").onclick = () => {
  const h = curHead();
  const im = h && h.front ? getImg(h.front.src) : null;
  if (!im || !im.naturalWidth) return toast("Load the front sheet first", "error");
  const cv = document.createElement("canvas");
  cv.width = cv.height = 1;
  const cx = cv.getContext("2d");
  cx.drawImage(im, 0, 0, 1, 1, 0, 0, 1, 1);
  const p = cx.getImageData(0, 0, 1, 1).data;
  if (p[3] < 250) return toast("That sheet is already see-through at the corner.", "");
  h.key.colour = "#" + [p[0], p[1], p[2]].map((v) => v.toString(16).padStart(2, "0")).join("");
  h.key.on = true;
  syncInputs();
  render();
};
$("panelClose").onclick = () => $("app").classList.remove("panel-open");

// Keyboard: space plays and pauses when focus is not on a control.
document.addEventListener("keydown", (e) => {
  if (e.code !== "Space") return;
  if (e.target !== document.body && !(e.target.tagName === "CANVAS")) return;
  e.preventDefault();
  togglePlay();
});
window.addEventListener("resize", render);

/* ---------- animation loop ---------- */
function frame(now) {
  const dt = Math.min(100, now - S.last);
  S.last = now;
  const ch = curChar();
  if (S.nodder && now - S.nodder.t0 > 1200) S.nodder = null;
  if (!S.playing && !S.drag) S.backNow = poseAt(ch, S.t).back;
  if (S.playing) {
    const end = Math.max(1, maxFrame(ch));
    S.t += dt * S.fps / 1000;
    if (S.t > end) {
      if (S.loop) S.t = S.t % end;
      else { S.t = end; S.playing = false; }
    }
  }
  if (S.playing || S.nodder || S.drag) {
    drawStage();
    drawBall(currentPose());
    if (S.playing) followPlayhead();
    drawTimeline();
  }
  updateTime();
  requestAnimationFrame(frame);
}

syncInputs();
render();
requestAnimationFrame(frame);
restore();

/* About tab, Author card, Licences (acronym links) & online-only Ads */
function initAboutAndAds() {
  const AUTHOR_FALLBACK_ICON = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4IiB3aWR0aD0iMTI4IiBoZWlnaHQ9IjEyOCI+CiAgPGNpcmNsZSBjeD0iNjQiIGN5PSI0NiIgcj0iMjQiIGZpbGw9IiNkOGRlZWEiIGZpbGwtb3BhY2l0eT0iMC45MiIvPgogIDxwYXRoIGQ9Ik0yMiAxMDhjMi0yMiAyMC0zNiA0Mi0zNnM0MCAxNCA0MiAzNiIgZmlsbD0iI2Q4ZGVlYSIgZmlsbC1vcGFjaXR5PSIwLjkyIi8+Cjwvc3ZnPg==";
  const AUTHOR_FALLBACK_BIO = "A local-first 2D head-turn studio for sheet slicing, pose keyframes, mouth rigs, blinks, matte masks, and frame sequence export.";
  const APP_LICENSE_CANDIDATES = ["ISC", "MIT", "OFL"];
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

initAboutAndAds();

// Test and handover hook
window.HeadStudio = {
  S, poseAt, parseLips, pickFrame, currentPose, cellRect, upsertKey, autoGrid, render,
  newHead, uid, curChar, curHead, ensureCharFinish, buildZip, crc32, renderExportFrame,
  matteFromRGBA, keyOutBackground, autosave, serialize,
};
})();
