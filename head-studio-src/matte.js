/* Head Studio: matte and background-key pixel maths. Pure functions, no DOM.
   A matte is white where something was drawn and black elsewhere (matte choker for VFX). */

/** Running minimum or maximum over a window of radius r, along one line (van Herk / Gil-Werman, O(n)).
    Pixels outside the line count as 0, so a shape touching the frame edge is choked there too. */
function extremeLine(src, dst, start, stride, n, r, isMax, buf) {
  const w = 2 * r + 1, m = n + 2 * r, { line, fwd, bwd } = buf, pick = isMax ? Math.max : Math.min;
  for (let i = 0; i < m; i++) line[i] = i >= r && i < r + n ? src[start + (i - r) * stride] : 0;
  for (let i = 0; i < m; i++) fwd[i] = i % w === 0 ? line[i] : pick(fwd[i - 1], line[i]);
  for (let i = m - 1; i >= 0; i--) bwd[i] = i === m - 1 || i % w === w - 1 ? line[i] : pick(bwd[i + 1], line[i]);
  for (let i = 0; i < n; i++) dst[start + i * stride] = pick(bwd[i], fwd[i + 2 * r]);
}
/** choke > 0 shrinks the white area, choke < 0 grows it, both in pixels. */
function chokeAlpha(a, W, H, choke) {
  const r = Math.abs(Math.round(choke));
  if (!r) return a;
  const len = Math.max(W, H) + 2 * r, buf = { line: new Uint8Array(len), fwd: new Uint8Array(len), bwd: new Uint8Array(len) };
  const mid = new Uint8Array(a.length), out = new Uint8Array(a.length), grow = choke < 0;
  for (let y = 0; y < H; y++) extremeLine(a, mid, y * W, 1, W, r, grow, buf);
  for (let x = 0; x < W; x++) extremeLine(mid, out, x, W, H, r, grow, buf);
  return out;
}
function boxLine(src, dst, start, stride, n, r) {
  const w = 2 * r + 1;
  let sum = 0;
  for (let i = 0; i <= r && i < n; i++) sum += src[start + i * stride];
  for (let i = 0; i < n; i++) {
    dst[start + i * stride] = (sum / w) + 0.5;
    if (i + r + 1 < n) sum += src[start + (i + r + 1) * stride];
    if (i - r >= 0) sum -= src[start + (i - r) * stride];
  }
}
/** Three box passes, close to a Gaussian. radius is the visible softening in pixels. */
function featherAlpha(a, W, H, radius) {
  const r = Math.round(radius / 2);
  if (r < 1) return a;
  let cur = a.slice();
  const tmp = new Uint8Array(a.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < H; y++) boxLine(cur, tmp, y * W, 1, W, r);
    for (let x = 0; x < W; x++) boxLine(tmp, cur, x, W, H, r);
  }
  return cur;
}
/** Turns RGBA pixels into an opaque white-on-black matte, in place. Order: hard edge, choke, feather, invert. */
function matteFromRGBA(data, W, H, o) {
  let a = new Uint8Array(W * H);
  for (let i = 0; i < a.length; i++) a[i] = data[i * 4 + 3];
  if (o.hard) for (let i = 0; i < a.length; i++) a[i] = a[i] >= o.level ? 255 : 0;
  a = featherAlpha(chokeAlpha(a, W, H, o.choke), W, H, o.feather);
  for (let i = 0; i < a.length; i++) {
    const v = o.invert ? 255 - a[i] : a[i];
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  return data;
}
/** Makes the background of an opaque sheet transparent. Only areas connected to the picture's
    border are removed, so white eyes or teeth inside a head are kept. */
function keyOutBackground(data, W, H, rgb, tolerance) {
  const soft = Math.max(1, tolerance * 0.5), limit = tolerance + soft;
  const dist = (p) => Math.max(Math.abs(data[p * 4] - rgb[0]), Math.abs(data[p * 4 + 1] - rgb[1]), Math.abs(data[p * 4 + 2] - rgb[2]));
  const seen = new Uint8Array(W * H), stack = [];
  const visit = (p) => { if (!seen[p]) { seen[p] = 1; stack.push(p); } };
  for (let x = 0; x < W; x++) { visit(x); visit((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { visit(y * W); visit(y * W + W - 1); }
  while (stack.length) {
    const p = stack.pop(), clear = data[p * 4 + 3] === 0, d = dist(p);
    if (!clear && d > limit) continue;
    data[p * 4 + 3] = clear ? 0 : Math.round(data[p * 4 + 3] * Math.max(0, (d - tolerance) / soft));
    if (!clear && d > tolerance) continue; // an edge pixel: soften it but do not spread further
    const x = p % W;
    if (x > 0) visit(p - 1);
    if (x < W - 1) visit(p + 1);
    if (p >= W) visit(p - W);
    if (p < W * (H - 1)) visit(p + W);
  }
  return data;
}
