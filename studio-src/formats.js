// @AS-02: FILE WRITERS (and a small AIFF reader, which Chromium cannot decode itself).
const toInt = (v, bits) => { const m = 2 ** (bits - 1); return Math.max(-m, Math.min(m - 1, Math.round(v * (m - 1)))); };
const putStr = (dv, o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };

function encodeWav(chs, sr, bits = 16) {
  const n = chs[0].length, nc = chs.length, bps = bits / 8, size = n * nc * bps, dv = new DataView(new ArrayBuffer(44 + size + (size & 1)));
  putStr(dv, 0, "RIFF"); dv.setUint32(4, dv.byteLength - 8, true); putStr(dv, 8, "WAVEfmt "); dv.setUint32(16, 16, true);
  dv.setUint16(20, bits === 32 ? 3 : 1, true); dv.setUint16(22, nc, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * nc * bps, true);
  dv.setUint16(32, nc * bps, true); dv.setUint16(34, bits, true); putStr(dv, 36, "data"); dv.setUint32(40, size, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++, o += bps) {
    const v = chs[c][i];
    if (bits === 32) dv.setFloat32(o, v, true);
    else if (bits === 24) { const s = toInt(v, 24); dv.setUint8(o, s & 255); dv.setUint8(o + 1, (s >> 8) & 255); dv.setUint8(o + 2, (s >> 16) & 255); }
    else dv.setInt16(o, toInt(v, 16), true);
  }
  return new Uint8Array(dv.buffer);
}

function encodeAiff(chs, sr) {
  const n = chs[0].length, nc = chs.length, size = n * nc * 2, dv = new DataView(new ArrayBuffer(54 + size));
  putStr(dv, 0, "FORM"); dv.setUint32(4, 46 + size); putStr(dv, 8, "AIFFCOMM"); dv.setUint32(16, 18); dv.setUint16(20, nc); dv.setUint32(22, n); dv.setUint16(26, 16);
  const exp = Math.floor(Math.log2(sr)); // 80-bit extended sample rate
  dv.setUint16(28, 16383 + exp); dv.setUint32(30, (sr * 2 ** (31 - exp)) >>> 0); dv.setUint32(34, 0);
  putStr(dv, 38, "SSND"); dv.setUint32(42, size + 8); dv.setUint32(46, 0); dv.setUint32(50, 0);
  let o = 54;
  for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++, o += 2) dv.setInt16(o, toInt(chs[c][i], 16));
  return new Uint8Array(dv.buffer);
}

/** Returns {sr, data} for uncompressed AIFF / AIFC (NONE, sowt), otherwise null. */
function decodeAiff(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const str = (o) => String.fromCharCode(...bytes.subarray(o, o + 4));
  if (bytes.length < 12 || str(0) !== "FORM" || !/^AIF[FC]$/.test(str(8))) return null;
  let nc = 0, frames = 0, bits = 0, sr = 0, little = false, pcm = -1;
  for (let o = 12; o + 8 <= bytes.length;) {
    const id = str(o), size = dv.getUint32(o + 4), b = o + 8;
    if (id === "COMM") {
      nc = dv.getUint16(b); frames = dv.getUint32(b + 2); bits = dv.getUint16(b + 6);
      sr = Math.round(dv.getUint32(b + 10) * 2 ** ((dv.getUint16(b + 8) & 0x7fff) - 16383 - 31));
      if (str(8) === "AIFC") { const t = str(b + 18); if (t === "sowt") little = true; else if (t !== "NONE") return null; }
    } else if (id === "SSND") pcm = b + 8 + dv.getUint32(b);
    o = b + size + (size & 1);
  }
  const bps = bits / 8;
  if (pcm < 0 || !nc || ![1, 2, 3].includes(bps)) return null;
  frames = Math.min(frames, Math.floor((bytes.length - pcm) / (nc * bps)));
  const data = Array.from({ length: Math.min(2, nc) }, () => new Float32Array(frames));
  for (let i = 0; i < frames; i++) for (let c = 0; c < data.length; c++) {
    const o = pcm + (i * nc + c) * bps;
    data[c][i] = bps === 2 ? dv.getInt16(o, little) / 32768 : bps === 1 ? dv.getInt8(o) / 128 : ((dv.getInt8(little ? o + 2 : o) << 16) | (dv.getUint8(o + 1) << 8) | dv.getUint8(little ? o : o + 2)) / 8388608;
  }
  return { sr, data };
}

/** FLAC 16-bit: fixed predictors with Rice coding (lossless). */
function encodeFlac(chs, sr) {
  const BLOCK = 4096, nc = chs.length, n = chs[0].length, out = [];
  let acc = 0, bits = 0, frame = [];
  const put = (v, w) => { for (let i = w - 1; i >= 0; i--) { acc = (acc << 1) | (Math.floor(v / 2 ** i) % 2); if (++bits === 8) { frame.push(acc); acc = 0; bits = 0; } } };
  const align = () => { if (bits) put(0, 8 - bits); };
  const crc = (arr, poly, width) => { let c = 0; const top = 1 << (width - 1), mask = (1 << width) - 1; for (const b of arr) { c ^= b << (width - 8); for (let i = 0; i < 8; i++) c = (c & top ? (c << 1) ^ poly : c << 1) & mask; } return c; };
  put(0x664c6143, 32); put(1, 1); put(0, 7); put(34, 24);
  put(BLOCK, 16); put(BLOCK, 16); put(0, 24); put(0, 24); put(sr, 20); put(nc - 1, 3); put(15, 5); put(n, 36);
  for (let i = 0; i < 4; i++) put(0, 32); // MD5 unknown
  out.push(Uint8Array.from(frame));
  for (let f = 0, start = 0; start < n; f++, start += BLOCK) {
    const len = Math.min(BLOCK, n - start);
    frame = [];
    put(0x3ffe, 14); put(0, 2); put(7, 4); put(0, 4); put(nc - 1, 4); put(4, 3); put(0, 1);
    const utf = f < 128 ? [f] : f < 2048 ? [0xc0 | (f >> 6), 0x80 | (f & 63)] : [0xe0 | (f >> 12), 0x80 | ((f >> 6) & 63), 0x80 | (f & 63)];
    for (const b of utf) put(b, 8);
    put(len - 1, 16);
    put(crc(frame, 0x07, 8), 8);
    for (let c = 0; c < nc; c++) {
      const s = new Int32Array(len);
      for (let i = 0; i < len; i++) s[i] = toInt(chs[c][start + i], 16);
      let res = s, order = 0, best = Infinity, cur = s;
      for (let o = 0; o <= 4 && o < len; o++) {
        let sum = 0; for (let i = o; i < len; i++) sum += Math.abs(cur[i]);
        if (sum < best) { best = sum; res = cur; order = o; }
        const next = new Int32Array(len); for (let i = o + 1; i < len; i++) next[i] = cur[i] - cur[i - 1]; cur = next;
      }
      const k = Math.max(0, Math.min(14, Math.floor(Math.log2(Math.max(1, best / (len - order))))));
      put(0, 1); put(8 + order, 6); put(0, 1);
      for (let i = 0; i < order; i++) put(s[i] & 0xffff, 16);
      put(0, 2); put(0, 4); put(k, 4);
      for (let i = order; i < len; i++) {
        const u = res[i] >= 0 ? res[i] * 2 : -res[i] * 2 - 1;
        for (let q = u >>> k; q > 0; q--) put(0, 1);
        put(1, 1);
        if (k) put(u & ((1 << k) - 1), k);
      }
    }
    align();
    put(crc(frame, 0x8005, 16), 16);
    out.push(Uint8Array.from(frame));
  }
  const all = new Uint8Array(out.reduce((a, b) => a + b.length, 0));
  out.reduce((o, b) => (all.set(b, o), o + b.length), 0);
  return all;
}

function encodeMp3(chs, sr, kbps = 192) {
  const enc = new lamejs.Mp3Encoder(chs.length, sr, kbps), parts = [];
  const ints = chs.map((c) => Int16Array.from(c, (v) => toInt(v, 16)));
  for (let i = 0; i < ints[0].length; i += 1152) {
    const b = enc.encodeBuffer(...ints.map((c) => c.subarray(i, i + 1152)));
    if (b.length) parts.push(new Uint8Array(b));
  }
  const end = enc.flush();
  if (end.length) parts.push(new Uint8Array(end));
  return new Blob(parts, { type: "audio/mpeg" });
}

// ---- ZIP (stored, no compression: audio does not shrink much anyway) ----------
const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(bytes) { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
/** files: [{ name, data: Uint8Array }] -> Uint8Array of a ZIP archive. */
function makeZip(files) {
  const enc = new TextEncoder(), parts = [], central = [], now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data);
    const local = new DataView(new ArrayBuffer(30)), dir = new DataView(new ArrayBuffer(46));
    local.setUint32(0, 0x04034b50, true); dir.setUint32(0, 0x02014b50, true); dir.setUint16(4, 20, true);
    for (const [dv, o] of [[local, 4], [dir, 6]]) {
      dv.setUint16(o, 20, true); dv.setUint16(o + 2, 0x0800, true); dv.setUint16(o + 4, 0, true);
      dv.setUint16(o + 6, time, true); dv.setUint16(o + 8, date, true);
      dv.setUint32(o + 10, crc, true); dv.setUint32(o + 14, f.data.length, true); dv.setUint32(o + 18, f.data.length, true);
      dv.setUint16(o + 22, name.length, true);
    }
    dir.setUint32(42, offset, true);
    parts.push(new Uint8Array(local.buffer), name, f.data);
    central.push(new Uint8Array(dir.buffer), name);
    offset += 30 + name.length + f.data.length;
  }
  const size = central.reduce((n, p) => n + p.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)], out = new Uint8Array(offset + size + 22);
  let o = 0;
  for (const p of all) { out.set(p, o); o += p.length; }
  return out;
}
const fileSafe = (s) => String(s).replace(/[^\p{L}\p{N}._ -]+/gu, "_").trim().slice(0, 60) || "audio";
function uniqueName(base, ext, taken) {
  let name = `${base}.${ext}`;
  for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${base}_${i}.${ext}`;
  taken.add(name.toLowerCase());
  return name;
}
