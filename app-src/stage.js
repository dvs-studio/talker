  // @BM-04: PROCEDURAL MOUTH & HEAD ARTWORK
  function drawProceduralMouth(ctx, visemeId, cx, cy, scale = 1.0, intensity = 1.0) {
    const v = VISEME_BY_ID.get(visemeId) || MASTER_VISEMES[0];
    const s = scale * clamp(0.7 + intensity * 0.3, 0.72, 1.38);
    const code = v.code;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    const outline = "#241518";
    const cavity = "#3d111b";
    const lipUpper = "#c86b68";
    const lipLower = "#dc867f";
    const teeth = "#f8f5ec";
    const tongue = "#d95d68";

    if (code === "rest") {
      ctx.beginPath();
      ctx.moveTo(-40, 1);
      ctx.quadraticCurveTo(0, 11, 40, 1);
      ctx.lineWidth = 4;
      ctx.strokeStyle = outline;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (code === "MBP") {
      ctx.fillStyle = lipUpper;
      ctx.beginPath();
      ctx.roundRect(-38, -8, 76, 16, 8);
      ctx.fill();
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-38, 0);
      ctx.lineTo(38, 0);
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Build cavity clip shape per viseme
    const makeCavity = () => {
      ctx.beginPath();
      if (code === "AI") { ctx.ellipse(0, 4, 38, 32, 0, 0, Math.PI * 2); }
      else if (code === "E") { ctx.roundRect(-44, -14, 88, 28, 12); }
      else if (code === "O") { ctx.ellipse(0, 2, 24, 29, 0, 0, Math.PI * 2); }
      else if (code === "U") { ctx.ellipse(0, 2, 15, 18, 0, 0, Math.PI * 2); }
      else if (code === "WQ") { ctx.ellipse(0, 2, 10, 12, 0, 0, Math.PI * 2); }
      else if (code === "FV") { ctx.roundRect(-36, -12, 72, 21, 9); }
      else if (code === "L") { ctx.roundRect(-36, -17, 72, 36, 16); }
      else { ctx.roundRect(-36, -11, 72, 22, 9); }
    };

    // Outer lip border
    makeCavity();
    ctx.lineWidth = 14;
    ctx.strokeStyle = lipLower;
    ctx.stroke();

    // Inner cavity clip + mask pattern
    ctx.save();
    makeCavity();
    ctx.fillStyle = cavity;
    ctx.fill();
    ctx.clip();

    if (code === "AI" || code === "O" || code === "U" || code === "L" || code === "E") {
      ctx.fillStyle = tongue;
      ctx.beginPath();
      const ty = code === "L" ? 4 : code === "E" ? 13 : code === "AI" ? 26 : 19;
      ctx.ellipse(0, ty, code === "O" || code === "U" ? 17 : 28, code === "L" ? 19 : 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (code === "AI" || code === "E" || code === "O" || code === "FV" || code === "L" || code === "etc") {
      ctx.fillStyle = teeth;
      const tw = code === "O" ? 18 : code === "FV" ? 30 : 36;
      const th = code === "FV" ? 14 : 11;
      const ty = code === "AI" ? -26 : code === "O" ? -23 : code === "L" ? -17 : -13;
      ctx.beginPath();
      ctx.roundRect(-tw, ty, tw * 2, th, 3);
      ctx.fill();
    }
    if (code === "FV") {
      ctx.fillStyle = lipLower;
      ctx.beginPath();
      ctx.roundRect(-34, 4, 68, 12, 6);
      ctx.fill();
    }
    ctx.restore();

    makeCavity();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = outline;
    ctx.stroke();
    ctx.restore();
  }

  function drawProceduralHead(ctx, char, size, isBlinking) {
    const s = size / 384;
    ctx.save();
    ctx.scale(s, s);
    // Shoulders
    ctx.fillStyle = char.shirt || "#34526b";
    ctx.beginPath();
    ctx.ellipse(192, 366, 128, 72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#1c1d24";
    ctx.stroke();
    // Neck
    ctx.fillStyle = char.skin || "#e8be9e";
    ctx.beginPath();
    ctx.roundRect(162, 278, 60, 66, 12);
    ctx.fill();
    ctx.stroke();
    // Back hair
    ctx.fillStyle = char.hair || "#2f241f";
    ctx.beginPath();
    ctx.ellipse(192, 148, 124, 114, 0, 0, Math.PI * 2);
    ctx.fill();
    // Face
    ctx.fillStyle = char.skin || "#e8be9e";
    ctx.beginPath();
    ctx.ellipse(192, 188, 108, 124, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Eyes
    for (const side of [-1, 1]) {
      const ex = 192 + side * 42;
      const ey = 160;
      if (isBlinking) {
        ctx.beginPath();
        ctx.moveTo(ex - 18, ey + 2);
        ctx.quadraticCurveTo(ex, ey + 10, ex + 18, ey + 2);
        ctx.lineWidth = 4;
        ctx.strokeStyle = "#1c1d24";
        ctx.stroke();
      } else {
        ctx.fillStyle = "#f7f6f2";
        ctx.beginPath();
        ctx.ellipse(ex, ey, 19, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = "#1c1d24";
        ctx.stroke();
        ctx.fillStyle = "#263344";
        ctx.beginPath();
        ctx.arc(ex, ey + 1, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#0e1116";
        ctx.beginPath();
        ctx.arc(ex, ey + 1, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(ex - 3, ey - 3, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(ex - 20, ey - 28);
      ctx.quadraticCurveTo(ex, ey - 34, ex + 20, ey - 28);
      ctx.lineWidth = 5;
      ctx.strokeStyle = char.hair || "#2f241f";
      ctx.stroke();
    }
    // Hair top fringe
    ctx.fillStyle = char.hair || "#2f241f";
    ctx.beginPath();
    ctx.ellipse(182, 66, 112, 50, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // @BM-05: MULTI-CHARACTER STAGE COMPOSITOR & BLINK SCHEDULER
  const stageCanvas = document.getElementById("stageCanvas");
  const stageCtx = stageCanvas.getContext("2d");

  function getManualEyeBlinkAt(charId, timeSec) {
    let left = false, right = false;
    const fps = Math.max(1, STATE.fps);
    for (const m of STATE.manualBlinks) {
      if (m.charId !== charId) continue;
      const dur = Math.max(1, m.holdFrames || 3) / fps;
      if (timeSec >= m.time && timeSec <= m.time + dur) {
        if (m.kind === "both") { left = true; right = true; }
        else if (m.kind === "left") left = true;
        else if (m.kind === "right") right = true;
      }
    }
    return { left, right };
  }

  function updateBlinks(nowSec) {
    for (const c of STATE.characters) {
      if (!c.nextBlinkAt) c.nextBlinkAt = nowSec + 1.5 + Math.random() * 2.5;
      if (nowSec >= c.nextBlinkAt) {
        c.blinkUntil = nowSec + 0.14;
        const interval = Math.max(1.2, c.blinkInterval || 3.4);
        c.nextBlinkAt = nowSec + interval * (0.7 + Math.random() * 0.6);
      }
      c.isBlinking = nowSec < (c.blinkUntil || 0);
    }
  }

  const BACKDROPS = {
    studio: ["#1d222c", "#12151b", "rgba(255,255,255,0.06)"],
    green: ["#00b140", "#00b140", null],
    white: ["#ffffff", "#e9ebf0", null],
    night: ["#0b1026", "#1b1140", "rgba(160,170,255,0.12)"]
  };
  function renderStageToContext(ctx, width, height, timeSec, nowSec = performance.now() / 1000) {
    ctx.clearRect(0, 0, width, height);
    const [top, bottom, floor] = BACKDROPS[STATE.backdrop] || BACKDROPS.studio;
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, top);
    bgGrad.addColorStop(1, bottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);
    if (floor) { ctx.fillStyle = floor; ctx.fillRect(0, height * 0.84, width, 1.5); }
    const flat = STATE.backdrop === "green" || STATE.backdrop === "white"; // keep keyable
    const chars = STATE.characters;
    if (!chars.length) return;
    const cols = chars.length === 1 ? 1 : chars.length <= 4 ? 2 : 3;
    const rows = Math.ceil(chars.length / cols);
    const pad = Math.min(width, height) * 0.04;
    const cellW = (width - pad * (cols + 1)) / cols;
    const cellH = (height - pad * (rows + 1)) / rows;

    updateBlinks(nowSec);

    chars.forEach((char, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = pad + col * (cellW + pad);
      const y = pad + row * (cellH + pad);
      const vis = getVisemeAt(char, timeSec);
      const isSpeaking = vis.visemeId !== 0;
      const isActive = char.id === STATE.activeCharacterId;

      // Character stage slot frame
      ctx.save();
      ctx.fillStyle = isSpeaking ? "rgba(255,255,255,0.035)" : "rgba(255,255,255,0.015)";
      if (!flat) {
      ctx.beginPath();
      ctx.roundRect(x, y, cellW, cellH, 10);
      ctx.fill();
      ctx.lineWidth = isSpeaking ? 2 : 1;
      ctx.strokeStyle = isSpeaking
        ? "rgba(240,154,54,0.75)"
        : isActive ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.08)";
      ctx.stroke();
      }

      // Head dimensions centered in cell
      const headSize = Math.min(cellW * 0.82, cellH * 0.82);
      const hx = x + (cellW - headSize) * 0.5;
      const hy = y + (cellH - headSize) * 0.42;

      const usePng = STATE.renderMode !== "vector" && (char.assetKey !== "vector" || Boolean(char.customAssets));
      const custom = char.customAssets;
      const headImg = usePng
        ? (custom && custom.head) || STATE.sampleAssets.heads[`head_${char.assetKey || "alex"}`] || STATE.sampleAssets.heads.head_alex
        : null;
      const blinkImg = usePng
        ? (custom && custom.blink) || STATE.sampleAssets.blinks[`blink_${char.assetKey || "alex"}`] || STATE.sampleAssets.blinks.blink_alex
        : null;

      const manualEye = getManualEyeBlinkAt(char.id, timeSec);
      const closeL = char.isBlinking || manualEye.left;
      const closeR = char.isBlinking || manualEye.right;
      if (headImg && headImg.complete && headImg.naturalWidth > 0) {
        ctx.drawImage(headImg, hx, hy, headSize, headSize);
        if ((closeL || closeR) && blinkImg && blinkImg.complete && blinkImg.naturalWidth > 0) {
          if (closeL && closeR) {
            ctx.drawImage(blinkImg, hx, hy, headSize, headSize);
          } else {
            ctx.save();
            ctx.beginPath();
            ctx.rect(closeL ? hx : hx + headSize * 0.5, hy, headSize * 0.5, headSize);
            ctx.clip();
            ctx.drawImage(blinkImg, hx, hy, headSize, headSize);
            ctx.restore();
          }
        }
      } else {
        ctx.save();
        ctx.translate(hx, hy);
        drawProceduralHead(ctx, char, headSize, closeL && closeR);
        ctx.restore();
      }

      // Mouth placement anchored relative to head center
      const vObj = VISEME_BY_ID.get(vis.visemeId) || MASTER_VISEMES[0];
      const vKey = vObj.code.toLowerCase();
      const mouthX = hx + headSize * 0.5 + (char.mouthX || 0) * (headSize / 384);
      const mouthY = hy + headSize * 0.5 + (char.mouthY ?? 52) * (headSize / 384);
      const mScale = (char.mouthScale || 1.0) * (headSize / 384);
      const mouthImg = usePng
        ? (custom && custom.mouths && custom.mouths[vKey]) || STATE.sampleAssets.mouths[vKey]
        : null;

      if (mouthImg && mouthImg.complete && mouthImg.naturalWidth > 0) {
        const mw = headSize * 0.34 * (char.mouthScale || 1.0) * clamp(0.84 + vis.intensity * 0.16, 0.8, 1.24);
        const mh = mw;
        ctx.drawImage(mouthImg, mouthX - mw * 0.5, mouthY - mh * 0.5, mw, mh);
      } else if (STATE.renderMode !== "png") {
        drawProceduralMouth(ctx, vis.visemeId, mouthX, mouthY, mScale * 1.15, vis.intensity);
      }

      if (STATE.showNames) {
      // Nameplate at bottom of slot
      const u = width / 800;
      const plateH = 26 * u;
      const py = y + cellH - plateH - 8 * u;
      ctx.fillStyle = "rgba(16,18,22,0.82)";
      ctx.beginPath();
      ctx.roundRect(x + 10 * u, py, cellW - 20 * u, plateH, 6 * u);
      ctx.fill();
      ctx.font = `600 ${13 * u}px "Inter Variable", sans-serif`;
      ctx.fillStyle = "#eef0f4";
      ctx.textBaseline = "middle";
      ctx.fillText(char.name, x + 20 * u, py + plateH * 0.5);

      ctx.font = `500 ${12 * u}px "JetBrains Mono Variable", monospace`;
      ctx.fillStyle = isSpeaking ? "#f09a36" : "#9aa3b2";
      const tagText = `${vObj.code} · ${vis.intensity.toFixed(1)}x`;
      const tw = ctx.measureText(tagText).width;
      ctx.fillText(tagText, x + cellW - 20 * u - tw, py + plateH * 0.5);
      }

      if (STATE.showGuides) {
        ctx.strokeStyle = "rgba(73,182,168,0.45)";
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(mouthX - 30, mouthY);
        ctx.lineTo(mouthX + 30, mouthY);
        ctx.moveTo(mouthX, mouthY - 22);
        ctx.lineTo(mouthX, mouthY + 22);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    });

    if (STATE.showGuides) {
      ctx.save();
      ctx.strokeStyle = "rgba(240,154,54,0.35)";
      ctx.lineWidth = 1;
      ctx.strokeRect(width * 0.05, height * 0.05, width * 0.9, height * 0.9);
      ctx.restore();
    }
  }

