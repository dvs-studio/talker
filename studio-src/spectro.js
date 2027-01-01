// @AS-09: SPECTROGRAM. One picture per source (sources never change), drawn in place of the waveform.
const SPEC_H = 128, SPEC_N = 1024, SPEC_COLS = 4096;
function specColour(k) { // dark -> violet -> teal -> amber -> white
  const stops = [[18, 21, 28], [59, 42, 110], [40, 140, 150], [255, 165, 61], [255, 245, 220]];
  const p = clamp(k, 0, 1) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(p)), m = p - i;
  return stops[i].map((v, c) => v + (stops[i + 1][c] - v) * m);
}
function spectrogramOf(src) {
  if (src.spec && src.spec.sr === S.sr) return src.spec;
  const a = src.data[0], b = src.data[1], n = a.length;
  const cols = clamp(Math.ceil(n / 512), 1, SPEC_COLS), hop = n / cols;
  const canvas = document.createElement("canvas");
  canvas.width = cols; canvas.height = SPEC_H;
  const g = canvas.getContext("2d"), img = g.createImageData(cols, SPEC_H);
  const win = Float32Array.from({ length: SPEC_N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / SPEC_N));
  // rows are spaced logarithmically from 60 Hz to the top of the band
  const top = S.sr / 2, bins = Array.from({ length: SPEC_H + 1 }, (_, y) => 60 * Math.pow(top / 60, y / SPEC_H) * SPEC_N / S.sr);
  const re = new Float32Array(SPEC_N), im = new Float32Array(SPEC_N);
  for (let x = 0; x < cols; x++) {
    const from = Math.round(x * hop + hop / 2 - SPEC_N / 2);
    for (let i = 0; i < SPEC_N; i++) { const j = from + i; re[i] = j >= 0 && j < n ? (b ? (a[j] + b[j]) / 2 : a[j]) * win[i] : 0; im[i] = 0; }
    fft(re, im);
    for (let y = 0; y < SPEC_H; y++) {
      const lo = Math.floor(bins[y]), hi = Math.max(lo + 1, Math.ceil(bins[y + 1]));
      let m = 0;
      for (let k = lo; k < hi && k <= SPEC_N / 2; k++) m = Math.max(m, Math.hypot(re[k], im[k]));
      const db = 20 * Math.log10(m / (SPEC_N / 4) + 1e-9), rgb = specColour((db + 90) / 80), o = ((SPEC_H - 1 - y) * cols + x) * 4;
      img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  src.spec = { canvas, cols, hop, sr: S.sr };
  return src.spec;
}
function drawSpectrogram(c, x, y, h) {
  const src = SOURCES.get(c.src), s = spectrogramOf(src);
  const sx = c.off * S.sr / s.hop, sw = Math.max(0.01, Math.min(s.cols - sx, c.len * S.sr / s.hop));
  g2.drawImage(s.canvas, sx, 0, sw, SPEC_H, x, y, Math.max(1, c.len * S.pps), h);
}
