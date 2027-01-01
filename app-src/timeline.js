  // @BM-06: TOUCH-FIRST UNIFIED TIMELINE & OVERVIEW
  const tlCanvas = document.getElementById("timelineCanvas");
  const tlCtx = tlCanvas.getContext("2d");
  const tlWrap = document.getElementById("timelineWrap");
  const TL_LEFT_GUTTER = 68;
  const TL_OVERHEAD_H = 26;
  const TL_RULER_H = 22;

  function hexToRgba(hex, alpha = 0.16) {
    const clean = String(hex || "#f09a36").replace("#", "");
    const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean.padEnd(6, "0");
    const n = parseInt(full.slice(0, 6), 16);
    if (!Number.isFinite(n)) return `rgba(240,154,54,${alpha})`;
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
  }

  function getTlMetrics() {
    const vz = clamp(STATE.timelineVZoom || 1.0, 0.65, 2.2);
    const wrapH = tlWrap.clientHeight || 220;
    const availH = Math.max(120, wrapH - TL_OVERHEAD_H - TL_RULER_H);
    const waveH = Math.max(100, Math.round(availH * clamp(vz, 0.85, 2.2)));
    const yOverhead = 0;
    const yRuler = TL_OVERHEAD_H;
    const yWave = yRuler + TL_RULER_H;
    const wavePhraseH = Math.round(waveH * 0.24);
    const waveWordH = Math.round(waveH * 0.24);
    const waveVisH = Math.max(28, waveH - wavePhraseH - waveWordH - 4);
    return { vz, waveH, yOverhead, yRuler, yWave, yChars: yWave + waveH, wavePhraseH, waveWordH, waveVisH };
  }

  const TL_GESTURE = {
    activePointers: new Map(),
    mode: null, // "scrub" | "edge" | "reorder" | "pan" | "pinch"
    dragEdge: null, // { charId, leftIndex }
    dragReorder: null, // { charId, index, origX }
    startX: 0,
    startY: 0,
    startScrollX: 0,
    startScrollY: 0,
    pinchStartDX: 0,
    pinchStartDY: 0,
    pinchStartHZoom: 140,
    pinchStartVZoom: 1.0,
    lastTapTime: 0,
    lastTapX: 0,
    lastTapY: 0,
    lastTapHitKey: "",
    block: null // phrase or word being moved or scaled (blocks.js)
  };

  function timeToX(t) {
    return TL_LEFT_GUTTER + (t * STATE.timelineZoom) - STATE.timelineScrollX;
  }
  function xToTime(x) {
    return clamp((x - TL_LEFT_GUTTER + STATE.timelineScrollX) / STATE.timelineZoom, 0, STATE.duration);
  }
  function snapTime(t) {
    if (!STATE.snap) return t;
    return Math.round(t * STATE.fps) / STATE.fps;
  }

  function resizeCanvases() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const tlRect = tlWrap.getBoundingClientRect();
    if (tlRect.width > 0 && tlRect.height > 0) {
      tlCanvas.width = Math.round(tlRect.width * dpr);
      tlCanvas.height = Math.round(tlRect.height * dpr);
      tlCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (typeof renderStageToContext === "function" && typeof stageCanvas !== "undefined" && typeof stageCtx !== "undefined") {
      renderStageToContext(stageCtx, stageCanvas.width, stageCanvas.height, STATE.playhead);
    }
  }

  function drawVisemePattern(ctx, pattern, x, y, w, h) {
    if (w < 10) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.strokeStyle = "rgba(0,0,0,0.22)";
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.lineWidth = 1;
    if (pattern === "diag") {
      for (let gx = x - h; gx < x + w; gx += 10) {
        ctx.beginPath(); ctx.moveTo(gx, y + h); ctx.lineTo(gx + h, y); ctx.stroke();
      }
    } else if (pattern === "horiz") {
      for (let gy = y + 6; gy < y + h; gy += 8) {
        ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke();
      }
    } else if (pattern === "vert") {
      for (let gx = x + 6; gx < x + w; gx += 9) {
        ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + h); ctx.stroke();
      }
    } else if (pattern === "cross") {
      for (let gx = x - h; gx < x + w; gx += 12) {
        ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + h, y + h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(gx + h, y); ctx.lineTo(gx, y + h); ctx.stroke();
      }
    } else if (pattern === "dots") {
      for (let gx = x + 6; gx < x + w; gx += 10) {
        for (let gy = y + 7; gy < y + h; gy += 10) ctx.fillRect(gx, gy, 2, 2);
      }
    } else if (pattern === "bar") {
      ctx.fillRect(x, y + h * 0.44, w, 4);
    } else if (pattern === "circle") {
      ctx.beginPath(); ctx.arc(x + Math.min(w * 0.5, 16), y + h * 0.5, 7, 0, Math.PI * 2); ctx.stroke();
    } else if (pattern === "ring") {
      ctx.beginPath(); ctx.arc(x + Math.min(w * 0.5, 16), y + h * 0.5, 5, 0, Math.PI * 2); ctx.stroke();
    } else if (pattern === "chevron") {
      for (let gx = x + 4; gx < x + w; gx += 12) {
        ctx.beginPath(); ctx.moveTo(gx, y + h * 0.3); ctx.lineTo(gx + 5, y + h * 0.5); ctx.lineTo(gx, y + h * 0.7); ctx.stroke();
      }
    } else if (pattern === "grid") {
      for (let gx = x + 8; gx < x + w; gx += 10) { ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + h); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(x, y + h * 0.5); ctx.lineTo(x + w, y + h * 0.5); ctx.stroke();
    }
    ctx.restore();
  }

  /** Collects unified non-overlapping spoken viseme blocks across ALL characters onto the single timeline layer. */
  function getUnifiedVisemeSlices() {
    const slices = [];
    const seen = new Set();
    const byId = new Map(STATE.characters.map((c) => [c.id, c]));
    for (const s of STATE.sentences) {
      const char = byId.get(s.charId);
      if (!char) continue;
      for (let vi = Math.max(0, getVisemeAt(char, s.start).index - 1); vi < char.visemes.length; vi++) {
        const seg = char.visemes[vi];
        if (seg.start >= s.end - 0.005) break;
        if (seg.end <= s.start + 0.005 || seg.visemeId === 0) continue;
        seen.add(seg);
        slices.push({ char, index: vi, seg, start: Math.max(seg.start, s.start), end: Math.min(seg.end, s.end) });
      }
    }
    // Shapes of the active character that sit outside any cue (manual edits, loudness mode)
    const active = getActiveCharacter();
    active?.visemes.forEach((seg, vi) => {
      if (!seen.has(seg) && seg.visemeId !== 0) slices.push({ char: active, index: vi, seg, start: seg.start, end: seg.end });
    });
    slices.sort((a, b) => a.start - b.start);
    return slices;
  }

  /** Small handles that show a phrase or word can be resized. */
  function drawGrips(x0, x1, y, h) {
    if (x1 - x0 < 14) return;
    tlCtx.fillStyle = "rgba(255,255,255,0.65)";
    tlCtx.fillRect(x0 + 3, y + 4, 2, h - 8);
    tlCtx.fillRect(x1 - 5, y + 4, 2, h - 8);
  }

  function renderTimeline() {
    const w = tlWrap.clientWidth;
    const h = tlWrap.clientHeight;
    if (!w || !h) return;
    tlCtx.clearRect(0, 0, w, h);

    const m = getTlMetrics();
    const maxScrollY = Math.max(0, m.yWave + m.waveH - h);
    STATE.timelineScrollY = clamp(STATE.timelineScrollY || 0, 0, maxScrollY);
    const yOff = -STATE.timelineScrollY;
    const yWave = m.yWave + yOff;
    const charById = new Map(STATE.characters.map((c) => [c.id, c]));
    const bakeLocked = Boolean(STATE.pendingBake);
    const editLocked = isEditingLocked();

    tlCtx.fillStyle = "#12141a";
    tlCtx.fillRect(0, 0, w, h);

    // 1. Unified Single-Layer Waveform Area (clipped below ruler)
    tlCtx.save();
    tlCtx.beginPath();
    tlCtx.rect(TL_LEFT_GUTTER, m.yWave, w - TL_LEFT_GUTTER, Math.max(0, h - m.yWave));
    tlCtx.clip();

    tlCtx.fillStyle = "#141821";
    tlCtx.fillRect(TL_LEFT_GUTTER, yWave, w - TL_LEFT_GUTTER, m.waveH);

    // Subtle outfit-color hue overlay per cast member's spoken sentence regions
    for (const s of STATE.sentences) {
      const char = charById.get(s.charId);
      if (!char) continue;
      const sx0 = Math.max(TL_LEFT_GUTTER, timeToX(s.start));
      const sx1 = Math.min(w, timeToX(s.end));
      if (sx1 <= sx0) continue;
      tlCtx.fillStyle = hexToRgba(char.shirt || "#f09a36", char.id === STATE.activeCharacterId ? 0.20 : 0.13);
      tlCtx.fillRect(sx0, yWave, sx1 - sx0, m.waveH);
      tlCtx.fillStyle = hexToRgba(char.shirt || "#f09a36", 0.55);
      tlCtx.fillRect(sx0, yWave, sx1 - sx0, 2);
    }

    // Center line + PCM audio waveform across the single layer
    const peaks = STATE.waveformPeaks;
    const midY = yWave + m.waveH * 0.5;
    tlCtx.strokeStyle = "rgba(255,255,255,0.06)";
    tlCtx.beginPath(); tlCtx.moveTo(TL_LEFT_GUTTER, midY); tlCtx.lineTo(w, midY); tlCtx.stroke();
    if (peaks && peaks.length > 0) {
      const amp = m.waveH * 0.44;
      tlCtx.fillStyle = bakeLocked ? "rgba(232,163,62,0.48)" : "rgba(73,182,168,0.52)";
      const barW = Math.max(1.2, (STATE.duration * STATE.timelineZoom) / peaks.length - 0.25);
      for (let i = 0; i < peaks.length; i++) {
        const t = (i / peaks.length) * STATE.duration;
        const px = timeToX(t);
        if (px < TL_LEFT_GUTTER || px > w) continue;
        const ph = Math.max(1.5, peaks[i] * amp);
        tlCtx.fillRect(px, midY - ph, barW, ph * 2);
      }
    }

    // Highlight pending Bake Preview spliced window
    if (bakeLocked) {
      const bx0 = Math.max(TL_LEFT_GUTTER, timeToX(STATE.pendingBake.startSec));
      const bx1 = Math.min(w, timeToX(STATE.pendingBake.endSec));
      if (bx1 > bx0) {
        tlCtx.fillStyle = "rgba(232,163,62,0.18)";
        tlCtx.fillRect(bx0, yWave, bx1 - bx0, m.waveH);
        tlCtx.strokeStyle = "#e8a33e";
        tlCtx.setLineDash([5, 3]);
        tlCtx.lineWidth = 1.5;
        tlCtx.strokeRect(bx0 + 0.5, yWave + 1, Math.max(2, bx1 - bx0 - 1), m.waveH - 2);
        tlCtx.setLineDash([]);
      }
    }

    // Temporary Effect Audio Layer overlay (v2.5) — shown while Eye toggle is visible
    if (STATE.effectLayer && STATE.effectLayer.visible) {
      const ePeaks = STATE.effectLayer.peaks;
      const eDur = STATE.effectLayer.buffer ? STATE.effectLayer.buffer.duration : STATE.duration;
      const laneY = yWave + m.waveH - Math.min(34, m.waveH * 0.24);
      const laneH = Math.min(30, m.waveH * 0.22);
      for (const rg of (STATE.effectLayer.regions || [])) {
        const ex0 = Math.max(TL_LEFT_GUTTER, timeToX(rg.start));
        const ex1 = Math.min(w, timeToX(rg.end));
        if (ex1 <= TL_LEFT_GUTTER || ex0 >= w) continue;
        const ew = Math.max(10, ex1 - ex0);
        tlCtx.fillStyle = "rgba(167,139,250,0.22)";
        tlCtx.fillRect(ex0, yWave, ew, m.waveH);
        tlCtx.fillStyle = "rgba(167,139,250,0.42)";
        tlCtx.beginPath();
        tlCtx.roundRect(ex0, laneY, ew, laneH, 4);
        tlCtx.fill();
        tlCtx.strokeStyle = "rgba(232,163,62,0.85)";
        tlCtx.lineWidth = 1;
        tlCtx.stroke();
        tlCtx.fillStyle = "#f7f3ff";
        tlCtx.font = '600 10px "JetBrains Mono Variable", monospace';
        tlCtx.textBaseline = "middle";
        if (ew >= 24) {
          tlCtx.save();
          tlCtx.beginPath(); tlCtx.rect(ex0 + 3, laneY, ew - 6, laneH); tlCtx.clip();
          tlCtx.fillText(`<${rg.tag}>`, ex0 + 5, laneY + laneH * 0.5);
          tlCtx.restore();
        }
      }
      if (ePeaks && ePeaks.length > 0) {
        tlCtx.fillStyle = "rgba(196,181,253,0.68)";
        const barW = Math.max(1.2, (eDur * STATE.timelineZoom) / ePeaks.length - 0.2);
        const eMid = laneY + laneH * 0.5;
        for (let i = 0; i < ePeaks.length; i++) {
          if (ePeaks[i] < 0.02) continue;
          const px = timeToX((i / ePeaks.length) * eDur);
          if (px < TL_LEFT_GUTTER || px > w) continue;
          const ph = Math.max(1, ePeaks[i] * laneH * 0.44);
          tlCtx.fillRect(px, eMid - ph, barW, ph * 2);
        }
      }
    }

    // Tier 1 inside waveform: Unified Cast Phrases (for ALL characters)
    const py = yWave + 4;
    const wy = yWave + m.wavePhraseH + 2;
    const vy = yWave + m.wavePhraseH + m.waveWordH + 2;

    for (const s of STATE.sentences) {
      const char = charById.get(s.charId);
      if (!char || !s.phrases) continue;
      const outfit = char.shirt || "#f09a36";
      for (const p of s.phrases) {
        const px0 = Math.max(TL_LEFT_GUTTER, timeToX(p.start));
        const px1 = timeToX(p.end);
        if (px1 > TL_LEFT_GUTTER && px0 < w) {
          const selP = STATE.selectionRange && STATE.selectionRange.kind === "phrase" && STATE.selectionRange.id === p.id;
          tlCtx.fillStyle = selP ? hexToRgba(outfit, 0.42) : hexToRgba(outfit, 0.22);
          tlCtx.strokeStyle = selP ? "#ffffff" : hexToRgba(outfit, 0.72);
          tlCtx.lineWidth = selP ? 1.8 : 1;
          tlCtx.beginPath();
          tlCtx.roundRect(px0 + 1, py, Math.max(4, px1 - px0 - 2), m.wavePhraseH - 4, 4);
          tlCtx.fill();
          tlCtx.stroke();
          if (STATE.timelineTool === "edit" && !editLocked) drawGrips(px0, px1, py, m.wavePhraseH - 4);
          if (px1 - px0 > 24) {
            tlCtx.save();
            tlCtx.beginPath(); tlCtx.rect(px0 + 4, py, px1 - px0 - 8, m.wavePhraseH - 4); tlCtx.clip();
            tlCtx.fillStyle = "#f4f6fa";
            tlCtx.font = '600 11px "Inter Variable", sans-serif';
            tlCtx.textBaseline = "middle";
            tlCtx.fillText(p.text, px0 + 6, py + (m.wavePhraseH - 4) * 0.5);
            tlCtx.restore();
          }
        }
        // Tier 2 inside waveform: Words
        if (p.words) {
          for (const wd of p.words) {
            const wx0 = Math.max(TL_LEFT_GUTTER, timeToX(wd.start));
            const wx1 = timeToX(wd.end);
            if (wx1 <= TL_LEFT_GUTTER || wx0 >= w) continue;
            const selW = STATE.selectionRange && STATE.selectionRange.kind === "word" && STATE.selectionRange.id === wd.id;
            tlCtx.fillStyle = selW ? "rgba(100,141,229,0.44)" : wd.unknown ? "rgba(232,163,62,0.22)" : "rgba(18,24,34,0.62)";
            tlCtx.strokeStyle = selW ? "#8bb4ff" : wd.unknown ? "rgba(232,163,62,0.8)" : "rgba(154,174,199,0.48)";
            tlCtx.lineWidth = selW ? 1.8 : 1;
            tlCtx.beginPath();
            tlCtx.roundRect(wx0 + 1, wy, Math.max(3, wx1 - wx0 - 2), m.waveWordH - 4, 3);
            tlCtx.fill();
            tlCtx.stroke();
            if (STATE.timelineTool === "edit" && !editLocked) drawGrips(wx0, wx1, wy, m.waveWordH - 4);
            if (wx1 - wx0 > 20) {
              tlCtx.save();
              tlCtx.beginPath(); tlCtx.rect(wx0 + 3, wy, wx1 - wx0 - 6, m.waveWordH - 4); tlCtx.clip();
              tlCtx.fillStyle = wd.unknown ? "#ffd591" : "#edf2f7";
              tlCtx.font = '600 10px "Inter Variable", sans-serif';
              tlCtx.textBaseline = "middle";
              tlCtx.fillText(wd.text, wx0 + 5, wy + (m.waveWordH - 4) * 0.52);
              tlCtx.restore();
            }
          }
        }
      }
    }

    // Tier 3 inside waveform: Unified Viseme Blocks across ALL characters
    const slices = getUnifiedVisemeSlices();
    for (const sl of slices) {
      const { char, index: vi, seg } = sl;
      const sx0 = Math.max(TL_LEFT_GUTTER, timeToX(sl.start));
      const sx1 = timeToX(sl.end);
      if (sx1 <= TL_LEFT_GUTTER || sx0 >= w) continue;
      const vObj = VISEME_BY_ID.get(seg.visemeId) || MASTER_VISEMES[0];
      const drawW = Math.max(2, sx1 - sx0);
      const selV = STATE.selectedSegment && STATE.selectedSegment.charId === char.id && STATE.selectedSegment.index === vi;
      const isDrag = TL_GESTURE.mode === "reorder" && TL_GESTURE.dragReorder && TL_GESTURE.dragReorder.charId === char.id && TL_GESTURE.dragReorder.index === vi;

      tlCtx.save();
      tlCtx.globalAlpha = isDrag ? 0.55 : (selV ? 0.94 : 0.78);
      tlCtx.fillStyle = vObj.color;
      tlCtx.fillRect(sx0, vy, drawW, m.waveVisH);
      drawVisemePattern(tlCtx, vObj.pattern, sx0, vy, drawW, m.waveVisH);
      tlCtx.restore();

      // Subtle bottom accent bar tying viseme to character outfit color
      tlCtx.fillStyle = char.shirt || "#f09a36";
      tlCtx.fillRect(sx0, vy + m.waveVisH - 3, drawW, 3);

      tlCtx.strokeStyle = selV ? "#ffffff" : (STATE.timelineTool === "edit" && !editLocked ? "rgba(240,154,54,0.65)" : "rgba(10,12,16,0.62)");
      tlCtx.lineWidth = selV ? 2 : 1;
      tlCtx.strokeRect(sx0 + 0.5, vy + 0.5, Math.max(1, drawW - 1), m.waveVisH - 1);

      if (STATE.timelineTool === "edit" && !editLocked && drawW >= 18) {
        tlCtx.fillStyle = "rgba(255,255,255,0.65)";
        tlCtx.fillRect(sx0 + drawW - 3, vy + 6, 2, m.waveVisH - 14);
      }

      if (drawW >= 22) {
        tlCtx.save();
        tlCtx.beginPath(); tlCtx.rect(sx0 + 2, vy, drawW - 4, m.waveVisH - 3); tlCtx.clip();
        tlCtx.fillStyle = "#0e1116";
        tlCtx.font = '700 10.5px "JetBrains Mono Variable", monospace';
        tlCtx.textBaseline = "middle";
        tlCtx.fillText(vObj.code, sx0 + 5, vy + (m.waveVisH - 3) * 0.52);
        tlCtx.restore();
      }
    }

    tlCtx.restore();

    // 2. Overhead Cast Nameplate Strip (ONLY cast name + outfit color underline, auto-moves with phrases)
    tlCtx.fillStyle = "#161922";
    tlCtx.fillRect(0, m.yOverhead, w, TL_OVERHEAD_H);
    tlCtx.strokeStyle = "#242934";
    tlCtx.beginPath(); tlCtx.moveTo(0, m.yRuler - 0.5); tlCtx.lineTo(w, m.yRuler - 0.5); tlCtx.stroke();

    tlCtx.save();
    tlCtx.beginPath(); tlCtx.rect(TL_LEFT_GUTTER, 0, w - TL_LEFT_GUTTER, TL_OVERHEAD_H); tlCtx.clip();
    tlCtx.font = '600 11px "Inter Variable", sans-serif';
    tlCtx.textBaseline = "middle";
    for (const s of STATE.sentences) {
      const char = charById.get(s.charId);
      if (!char) continue;
      const rawX0 = timeToX(s.start);
      const rawX1 = timeToX(s.end);
      if (rawX1 < TL_LEFT_GUTTER + 4 || rawX0 > w - 4) continue;
      const label = char.name;
      const textW = tlCtx.measureText(label).width;
      const chipW = textW + 14;
      const clampedX = Math.max(TL_LEFT_GUTTER + 3, rawX0 + 2);
      const drawChipW = Math.min(chipW, Math.max(20, rawX1 - clampedX - 2));
      const outfit = char.shirt || "#f09a36";

      tlCtx.fillStyle = char.id === STATE.activeCharacterId ? hexToRgba(outfit, 0.24) : "rgba(255,255,255,0.05)";
      tlCtx.beginPath();
      tlCtx.roundRect(clampedX, 3, drawChipW, TL_OVERHEAD_H - 6, 4);
      tlCtx.fill();

      tlCtx.save();
      tlCtx.beginPath(); tlCtx.rect(clampedX + 2, 3, drawChipW - 4, TL_OVERHEAD_H - 6); tlCtx.clip();
      tlCtx.fillStyle = char.id === STATE.activeCharacterId ? "#ffffff" : "#d0d6e0";
      tlCtx.fillText(label, clampedX + 7, TL_OVERHEAD_H * 0.45);
      tlCtx.restore();

      // Outfit color underline spanning the phrase range overhead
      tlCtx.fillStyle = outfit;
      tlCtx.fillRect(clampedX, TL_OVERHEAD_H - 4, Math.max(12, Math.min(rawX1, w) - clampedX - 2), 3);
    }
    tlCtx.restore();

    // 3. Timeline Numbers Ruler (switches cleanly between seconds and frame numbers)
    tlCtx.fillStyle = "#1b1f28";
    tlCtx.fillRect(0, m.yRuler, w, TL_RULER_H);
    tlCtx.strokeStyle = "#2a2f3a";
    tlCtx.beginPath(); tlCtx.moveTo(0, m.yWave - 0.5); tlCtx.lineTo(w, m.yWave - 0.5); tlCtx.stroke();

    const secStep = [0.25, 0.5, 1, 2, 5, 10, 30, 60].find((v) => v * STATE.timelineZoom >= 62) || 120;
    const tStart = Math.max(0, Math.floor(xToTime(TL_LEFT_GUTTER) / secStep) * secStep);
    const tEnd = Math.min(STATE.duration, xToTime(w) + secStep);
    tlCtx.font = '500 10px "JetBrains Mono Variable", monospace';
    tlCtx.textBaseline = "middle";
    for (let t = tStart; t <= tEnd + 0.001; t += secStep) {
      const px = timeToX(t);
      if (px < TL_LEFT_GUTTER - 4) continue;
      tlCtx.strokeStyle = "#3a4252";
      tlCtx.beginPath(); tlCtx.moveTo(px, m.yWave - 8); tlCtx.lineTo(px, m.yWave); tlCtx.stroke();
      tlCtx.fillStyle = "#9aa3b2";
      const lbl = STATE.timeDisplayUnit === "f" ? `f${Math.round(t * STATE.fps)}` : `${t.toFixed(secStep < 1 ? 2 : 1)}s`;
      tlCtx.fillText(lbl, px + 4, m.yRuler + TL_RULER_H * 0.48);
    }

    // Manual blink marker pins along ruler
    for (const mb of STATE.manualBlinks) {
      const bx = timeToX(mb.time);
      if (bx < TL_LEFT_GUTTER || bx > w) continue;
      tlCtx.fillStyle = mb.kind === "left" ? "#64b5f6" : mb.kind === "right" ? "#ba68c8" : "#52b77b";
      tlCtx.beginPath();
      tlCtx.arc(bx, m.yWave - 5, 3.5, 0, Math.PI * 2);
      tlCtx.fill();
    }

    // 4. Compact Left Gutter Labels
    tlCtx.fillStyle = "#181b22";
    tlCtx.fillRect(0, m.yWave, TL_LEFT_GUTTER, h - m.yWave);
    tlCtx.strokeStyle = "#2a2f3a";
    tlCtx.beginPath(); tlCtx.moveTo(TL_LEFT_GUTTER - 0.5, 0); tlCtx.lineTo(TL_LEFT_GUTTER - 0.5, h); tlCtx.stroke();

    tlCtx.font = '600 10px "Inter Variable", sans-serif';
    tlCtx.fillStyle = "#7e899b";
    tlCtx.fillText("Cast", 10, TL_OVERHEAD_H * 0.5);
    tlCtx.fillText(STATE.timeDisplayUnit === "f" ? "Frame" : "Sec", 10, m.yRuler + TL_RULER_H * 0.5);

    tlCtx.fillStyle = "#9aa3b2";
    tlCtx.fillText("Phrase", 10, py + (m.wavePhraseH - 4) * 0.5);
    tlCtx.fillText("Word", 10, wy + (m.waveWordH - 4) * 0.5);
    tlCtx.fillText("Viseme", 10, vy + m.waveVisH * 0.5);

    // 5. Active Selection Range Bracket
    if (STATE.selectionRange) {
      const sx0 = Math.max(TL_LEFT_GUTTER, timeToX(STATE.selectionRange.start));
      const sx1 = Math.min(w, timeToX(STATE.selectionRange.end));
      if (sx1 > sx0) {
        tlCtx.fillStyle = "rgba(240,154,54,0.08)";
        tlCtx.fillRect(sx0, m.yRuler, sx1 - sx0, h - m.yRuler);
        tlCtx.strokeStyle = "rgba(240,154,54,0.82)";
        tlCtx.lineWidth = 1.5;
        tlCtx.beginPath();
        tlCtx.moveTo(sx0, m.yRuler); tlCtx.lineTo(sx0, h);
        tlCtx.moveTo(sx1, m.yRuler); tlCtx.lineTo(sx1, h);
        tlCtx.stroke();
      }
    }

    // 6. Playhead
    const phX = timeToX(STATE.playhead);
    if (phX >= TL_LEFT_GUTTER - 1 && phX <= w) {
      tlCtx.strokeStyle = "#f09a36";
      tlCtx.lineWidth = 2;
      tlCtx.beginPath(); tlCtx.moveTo(phX, m.yRuler); tlCtx.lineTo(phX, h); tlCtx.stroke();
      tlCtx.fillStyle = "#f09a36";
      tlCtx.beginPath();
      tlCtx.moveTo(phX - 6, m.yRuler); tlCtx.lineTo(phX + 6, m.yRuler); tlCtx.lineTo(phX, m.yRuler + 9);
      tlCtx.closePath();
      tlCtx.fill();
    }
  }

  function hitTestTimeline(x, y) {
    const m = getTlMetrics();
    const yWave = m.yWave - (STATE.timelineScrollY || 0);
    if (x < TL_LEFT_GUTTER || y < m.yWave) return { type: "ruler" };

    const t = xToTime(x);
    const pyEnd = yWave + m.wavePhraseH;
    const wyEnd = yWave + m.wavePhraseH + m.waveWordH;
    const charById = new Map(STATE.characters.map((c) => [c.id, c]));

    const ordered = STATE.sentences.slice().sort((a, b) => (b.charId === STATE.activeCharacterId) - (a.charId === STATE.activeCharacterId));

    // Tier 1: Phrases across ALL characters
    if (y < pyEnd) {
      for (const s of ordered) {
        const char = charById.get(s.charId);
        if (!char || !s.phrases) continue;
        for (const p of s.phrases) {
          if (t >= p.start && t <= p.end) return { type: "phrase", char, item: p };
        }
      }
      return { type: "ruler" };
    }

    // Tier 2: Words across ALL characters
    if (y < wyEnd) {
      for (const s of ordered) {
        const char = charById.get(s.charId);
        if (!char || !s.phrases) continue;
        for (const p of s.phrases) {
          for (const wd of (p.words || [])) {
            if (t >= wd.start && t <= wd.end) return { type: "word", char, item: wd };
          }
        }
      }
      return { type: "ruler" };
    }

    // Tier 3: Unified Visemes with generous 11px touch edge hitboxes
    const slices = getUnifiedVisemeSlices();
    for (const sl of slices) {
      const edgeX = timeToX(sl.seg.end);
      if (sl.index < sl.char.visemes.length - 1 && Math.abs(x - edgeX) <= 11 && STATE.timelineTool === "edit") {
        return { type: "edge", char: sl.char, leftIndex: sl.index };
      }
    }
    for (const sl of slices) {
      if (t >= sl.start && t <= sl.end) {
        return { type: "segment", char: sl.char, index: sl.index };
      }
    }

    // Fallback to active character segment for blank areas
    const activeChar = getActiveCharacter();
    if (activeChar) {
      const hit = getVisemeAt(activeChar, t);
      return { type: "segment", char: activeChar, index: hit.index };
    }
    return { type: "ruler" };
  }

  function fitTimelineToView() {
    const usable = Math.max(200, tlWrap.clientWidth - TL_LEFT_GUTTER - 24);
    STATE.timelineZoom = clamp(usable / Math.max(1, STATE.duration), 20, 700);
    STATE.timelineScrollX = 0;
    STATE.timelineScrollY = 0;
    const hs = document.getElementById("hZoomSlider");
    if (hs) hs.value = String(Math.round(STATE.timelineZoom));
  }


  /** Whole-project overview above the timeline: waveform, cues, visible window. Tap or drag to jump. */
  const ovCanvas = $("overviewCanvas");
  const ovCtx = ovCanvas.getContext("2d");
  function renderOverview() {
    const w = ovCanvas.clientWidth, h = ovCanvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (ovCanvas.width !== Math.round(w * dpr)) { ovCanvas.width = Math.round(w * dpr); ovCanvas.height = Math.round(h * dpr); }
    ovCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ovCtx.clearRect(0, 0, w, h);
    const x = (t) => (t / STATE.duration) * w;
    const peaks = STATE.waveformPeaks;
    ovCtx.fillStyle = "rgba(76,198,180,0.45)";
    for (let px = 0; px < w; px += 2) {
      const v = peaks[Math.floor((px / w) * peaks.length)] || 0;
      ovCtx.fillRect(px, h / 2 - v * (h / 2 - 3), 1, Math.max(1, v * (h - 6)));
    }
    const colors = new Map(STATE.characters.map((c) => [c.id, c.shirt]));
    for (const s of STATE.sentences) {
      ovCtx.fillStyle = colors.get(s.charId) || "#ffa53d";
      ovCtx.fillRect(x(s.start), h - 4, Math.max(2, x(s.end - s.start)), 4);
    }
    const from = STATE.timelineScrollX / STATE.timelineZoom;
    const span = (tlWrap.clientWidth - TL_LEFT_GUTTER) / STATE.timelineZoom;
    ovCtx.strokeStyle = "rgba(255,255,255,0.5)";
    ovCtx.strokeRect(x(from) + 0.5, 0.5, Math.max(6, Math.min(w - x(from), x(span))) - 1, h - 1);
    ovCtx.fillStyle = "#ffa53d";
    ovCtx.fillRect(x(STATE.playhead) - 1, 0, 2, h);
  }
  const maxScrollX = () => Math.max(0, STATE.duration * STATE.timelineZoom - (tlWrap.clientWidth - TL_LEFT_GUTTER) + 60);
