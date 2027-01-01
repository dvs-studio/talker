  // @BM-07: EXPORTERS (MOHO, RHUBARB, HYBRID .PGO) & AI BLENDING ENGINE
  /**
   * Export-only AI-Assisted Viseme Blending Engine.
   * Performs frame-by-frame weighted linear interpolation of viseme intensity
   * and continuous mouth geometry (open / round / wide) across adjacent transitions.
   * STRICTLY inactive during timeline display, .pgo load/save, and audio re-processing.
   */
  function computeBlendedFrameSeries(char, fps, blendWindowFrames) {
    const totalFrames = Math.max(1, Math.ceil(STATE.duration * fps));
    const raw = [];
    for (let f = 0; f < totalFrames; f++) {
      const t = f / fps;
      const seg = getVisemeAt(char, t);
      raw.push({ frame: f, time: t, visemeId: seg.visemeId, intensity: seg.intensity });
    }
    const halfW = Math.max(1, blendWindowFrames);
    return raw.map((cur, idx) => {
      const weights = new Float32Array(10);
      let wSum = 0;
      let open = 0, round = 0, wide = 0, intensitySum = 0;
      for (let k = -halfW; k <= halfW; k++) {
        const j = clamp(idx + k, 0, raw.length - 1);
        // Smooth raised-cosine kernel
        const norm = Math.abs(k) / (halfW + 1);
        const w = 0.5 * (1 + Math.cos(Math.PI * norm));
        const sample = raw[j];
        const vObj = VISEME_BY_ID.get(sample.visemeId) || MASTER_VISEMES[0];
        weights[sample.visemeId] += w * sample.intensity;
        open += vObj.open * w * sample.intensity;
        round += vObj.round * w * sample.intensity;
        wide += vObj.wide * w * sample.intensity;
        intensitySum += sample.intensity * w;
        wSum += w;
      }
      let dominantId = cur.visemeId, maxW = -1;
      for (let v = 0; v < 10; v++) {
        if (weights[v] > maxW) { maxW = weights[v]; dominantId = v; }
      }
      const normSum = Math.max(0.0001, wSum);
      const totalVWeight = weights.reduce((a, b) => a + b, 0) || 1;
      const secondary = [];
      for (let v = 0; v < 10; v++) {
        const share = weights[v] / totalVWeight;
        if (share >= 0.08 && v !== dominantId) {
          secondary.push(`${VISEME_BY_ID.get(v).code}:${share.toFixed(2)}`);
        }
      }
      return {
        frame: cur.frame,
        time: cur.time,
        visemeId: dominantId,
        viseme: VISEME_BY_ID.get(dominantId),
        intensity: quantizeIntensity(intensitySum / normSum),
        open: open / normSum,
        round: round / normSum,
        wide: wide / normSum,
        blends: secondary
      };
    });
  }

  function exportMohoOrRhubarb(standard, suffix) {
    const targetId = document.getElementById("exportCharSelect").value || STATE.activeCharacterId;
    const char = STATE.characters.find((c) => c.id === targetId) || getActiveCharacter();
    if (!char) return;
    const fps = STATE.fps;
    const useAiBlend = Boolean(STATE.aiBlendOnExport);
    const dedup = Boolean(STATE.dedupExport);
    const includeInt = Boolean(STATE.includeIntensityExport);

    let frames;
    if (useAiBlend) {
      frames = computeBlendedFrameSeries(char, fps, STATE.blendWindowFrames);
    } else {
      const total = Math.max(1, Math.ceil(STATE.duration * fps));
      frames = [];
      for (let f = 0; f < total; f++) {
        const seg = getVisemeAt(char, f / fps);
        const vObj = VISEME_BY_ID.get(seg.visemeId) || MASTER_VISEMES[0];
        frames.push({ frame: f, time: f / fps, visemeId: seg.visemeId, viseme: vObj, intensity: seg.intensity, open: vObj.open, round: vObj.round, wide: vObj.wide, blends: [] });
      }
    }

    const lines = [];
    if (standard === "moho" && suffix === "dat") {
      lines.push("MohoSwitch1");
    } else if (suffix === "tsv") {
      const cols = ["frame", "time_sec", "shape"];
      if (includeInt) cols.push("intensity");
      if (useAiBlend) cols.push("open", "round", "wide", "ai_blends");
      lines.push(cols.join("\t"));
    }

    let lastShape = null;
    for (const fr of frames) {
      const shape = standard === "moho" ? fr.viseme.moho : fr.viseme.rhubarb;
      if (dedup && shape === lastShape && !useAiBlend) continue;
      lastShape = shape;
      if (suffix === "dat") {
        if (standard === "moho") {
          lines.push(`${fr.frame + 1} ${shape}${includeInt && useAiBlend ? ` # int=${fr.intensity.toFixed(1)}` : ""}`);
        } else {
          lines.push(`${fr.time.toFixed(3)}\t${shape}${useAiBlend && fr.blends.length ? `\t# ${fr.blends.join(",")}` : ""}`);
        }
      } else {
        const row = [fr.frame + 1, fr.time.toFixed(4), shape];
        if (includeInt) row.push(fr.intensity.toFixed(1));
        if (useAiBlend) row.push(fr.open.toFixed(3), fr.round.toFixed(3), fr.wide.toFixed(3), fr.blends.join("|") || "-");
        lines.push(row.join("\t"));
      }
    }

    const safeName = `${STATE.projectName}_${char.name}_${standard}${useAiBlend ? "_aiblend" : ""}.${suffix}`.replace(/[^a-zA-Z0-9._-]/g, "_");
    downloadBlob(new Blob([lines.join("\n") + "\n"], { type: "text/plain;charset=utf-8" }), safeName);
    makeToast(`Exported ${safeName}${useAiBlend ? " (AI Blend active)" : ""}.`, "success");
  }

  /** Serializes project as hybrid Papagayo v1 text + // @NON_SPEECH_FOOTER JSON metadata. */
  function serializeHybridPgo() {
    const fps = STATE.fps;
    const totalFrames = Math.max(1, Math.round(STATE.duration * fps));
    const lines = [
      "lipsync version 1",
      STATE.audioName || "audio.wav",
      String(fps),
      String(totalFrames),
      String(STATE.characters.length)
    ];

    for (const char of STATE.characters) {
      lines.push(`\t${char.name}`);
      const charSents = STATE.sentences.filter((s) => s.charId === char.id);
      const fullText = charSents.map((s) => s.text).join(" ").trim();
      lines.push(`\t${fullText}`);
      const allPhrases = charSents.flatMap((s) => s.phrases || []);
      lines.push(`\t${allPhrases.length}`);
      for (const p of allPhrases) {
        const pWords = p.words || [];
        const ps = Math.round(p.start * fps);
        const pe = Math.round(p.end * fps);
        lines.push(`\t\t${p.text}`);
        lines.push(`\t\t${ps}`);
        lines.push(`\t\t${pe}`);
        lines.push(`\t\t${pWords.length}`);
        for (const wd of pWords) {
          const ws = Math.round(wd.start * fps);
          const we = Math.round(wd.end * fps);
          const segsInWord = char.visemes.filter((v) => v.end > wd.start + 0.002 && v.start < wd.end - 0.002 && v.visemeId !== 0);
          lines.push(`\t\t\t${wd.text} ${ws} ${we} ${segsInWord.length}`);
          for (const sg of segsInWord) {
            const vCode = (VISEME_BY_ID.get(sg.visemeId) || MASTER_VISEMES[0]).moho;
            lines.push(`\t\t\t\t${Math.round(sg.start * fps)} ${vCode}`);
          }
        }
      }
    }

    const footer = {
      schema: "lip-sync-studio-hybrid-pgo",
      version: APP_VERSION,
      projectName: STATE.projectName,
      audioName: STATE.audioName,
      fps: STATE.fps,
      duration: STATE.duration,
      aiBlendOnExport: STATE.aiBlendOnExport, // Stored as preference only; never alters .pgo timeline values
      blendWindowFrames: STATE.blendWindowFrames,
      ttsEngine: STATE.ttsEngine,
      manualBlinks: STATE.manualBlinks,
      blinkConfig: STATE.blinkConfig,
      osVoicePrefs: STATE.osVoicePrefs,
      characters: STATE.characters.map(({ customAssets, isBlinking, nextBlinkAt, blinkUntil, ...c }) => c),
      sentences: STATE.sentences
    };
    lines.push("");
    lines.push("// @NON_SPEECH_FOOTER");
    lines.push(JSON.stringify(footer, null, 2));
    return lines.join("\n");
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // @BM-08: BAKED VIDEO EXPORTER (MEDIARECORDER + AUDIO MUX)
  let _videoExportRunning = false;
  async function exportBakedVideo() {
    if (_videoExportRunning) return;
    _videoExportRunning = true;
    const btn = document.getElementById("btnExportVideo");
    const wrap = document.getElementById("videoProgressWrap");
    const bar = document.getElementById("videoProgressBar");
    const pct = document.getElementById("videoProgressPct");
    const label = document.getElementById("videoProgressLabel");
    btn.disabled = true;
    wrap.hidden = false;
    const wasLoop = STATE.loop;
    STATE.loop = false;
    STATE.playingSelectionOnly = false; // or the main loop would stop the audio at the old selection
    label.textContent = "Preparing canvas + audio stream…";

    try {
      const [rw, rh] = document.getElementById("videoResSelect").value.split("x").map(Number);
      const wantMp4 = document.getElementById("videoFormatSelect").value === "mp4";
      const offCanvas = document.createElement("canvas");
      offCanvas.width = rw;
      offCanvas.height = rh;
      const offCtx = offCanvas.getContext("2d");

      const mimeCandidates = wantMp4
        ? ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"]
        : ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
      const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "video/webm";
      const ext = mimeType.includes("mp4") ? "mp4" : "webm";

      const videoStream = offCanvas.captureStream(STATE.fps);
      const tracks = [...videoStream.getVideoTracks()];
      let destNode = null;
      if (AUDIO_ENGINE.buffer) {
        const ctx = AUDIO_ENGINE.ensureContext();
        destNode = ctx.createMediaStreamDestination();
        tracks.push(...destNode.stream.getAudioTracks());
      }
      const combined = new MediaStream(tracks);
      const recorder = new MediaRecorder(combined, { mimeType, videoBitsPerSecond: 4_500_000 });
      const chunks = [];
      recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };

      const donePromise = new Promise((res) => { recorder.onstop = () => res(); });
      AUDIO_ENGINE.pause();
      AUDIO_ENGINE.setMuted(false);

      recorder.start(100);
      const tStartPerf = performance.now();
      if (AUDIO_ENGINE.buffer && destNode) {
        AUDIO_ENGINE.play(0, destNode);
      }

      const totalMs = STATE.duration * 1000;
      label.textContent = `Recording ${rw}×${rh} (${ext.toUpperCase()})…`;
      await new Promise((resolve) => {
        function step() {
          const elapsedMs = performance.now() - tStartPerf;
          const t = clamp(elapsedMs / 1000, 0, STATE.duration);
          renderStageToContext(offCtx, rw, rh, t, performance.now() / 1000);
          const p = clamp((elapsedMs / totalMs) * 100, 0, 100);
          bar.style.width = `${p.toFixed(1)}%`;
          pct.textContent = `${Math.round(p)}%`;
          if (elapsedMs < totalMs + 120) requestAnimationFrame(step);
          else resolve();
        }
        requestAnimationFrame(step);
      });

      AUDIO_ENGINE.pause();
      recorder.stop();
      await donePromise;

      const outBlob = new Blob(chunks, { type: mimeType });
      const filename = `${STATE.projectName.replace(/[^a-zA-Z0-9_-]/g, "_")}.${ext}`;
      downloadBlob(outBlob, filename);
      label.textContent = `Saved ${filename}`;
      makeToast(`Video exported: ${filename}`, "success");
    } catch (err) {
      makeToast(`Video export failed: ${err.message}`, "error");
      label.textContent = "Export failed";
    } finally {
      _videoExportRunning = false;
      btn.disabled = false;
      STATE.loop = wasLoop;
      AUDIO_ENGINE.setMuted(STATE.liveVoice);
    }
  }

  // @BM-10: .PGO LOADER & HYBRID PARSER
  function parseHybridPgo(rawText, filename = "project.pgo") {
    const marker = "// @NON_SPEECH_FOOTER";
    const idx = rawText.indexOf(marker);
    let footer = null;
    const headText = idx >= 0 ? rawText.slice(0, idx) : rawText;
    if (idx >= 0) {
      const jsonPart = rawText.slice(idx + marker.length).trim();
      footer = JSON.parse(jsonPart);
    }

    const lines = headText.replace(/\r/g, "").split("\n");
    const isPgoV1 = (lines[0] || "").trim().toLowerCase().startsWith("lipsync version");

    if (footer && footer.schema === "lip-sync-studio-hybrid-pgo" && Array.isArray(footer.characters)) {
      pushHistory();
      STATE.manualBlinks = Array.isArray(footer.manualBlinks) ? footer.manualBlinks : [];
      if (footer.blinkConfig) STATE.blinkConfig = { ...STATE.blinkConfig, ...footer.blinkConfig };
      STATE.projectName = footer.projectName || filename.replace(/\.pgo$/i, "");
      STATE.audioName = footer.audioName || STATE.audioName;
      STATE.fps = Number(footer.fps) || 24;
      STATE.duration = Math.max(1.0, Number(footer.duration) || STATE.duration);
      STATE.aiBlendOnExport = Boolean(footer.aiBlendOnExport);
      STATE.blendWindowFrames = clamp(Number(footer.blendWindowFrames) || 2, 1, 6);
      if (footer.ttsEngine === "os" || footer.ttsEngine === "builtin") STATE.ttsEngine = footer.ttsEngine;
      if (footer.osVoicePrefs && typeof footer.osVoicePrefs === "object") {
        STATE.osVoicePrefs = { ...STATE.osVoicePrefs, ...footer.osVoicePrefs };
        saveOsVoicePrefs();
      }
      document.getElementById("blendWindowFrames").value = String(STATE.blendWindowFrames);
      document.getElementById("valBlendWin").textContent = String(STATE.blendWindowFrames);
      STATE.characters = footer.characters.map((c, i) => ensureCharacterShape({ ...c, customAssets: null }, i));
      STATE.characters.forEach(normalizeCharacterVisemes);
      STATE.sentences = (Array.isArray(footer.sentences) ? footer.sentences : []).map((q) => {
        const { effects, ...line } = q;
        if (effects?.length && !/<[a-z]+>/i.test(line.text)) line.text = `${effects.map((e) => `<${e.tag}>`).join(" ")} ${line.text}`;
        return line;
      });
      STATE.activeCharacterId = STATE.characters[0]?.id || "";
      STATE.selectedSegment = null;
      finishProjectLoad();
      return { hybrid: true, voices: STATE.characters.length };
    }

    if (!isPgoV1) {
      throw new Error("Unrecognized .pgo format. Expected Papagayo v1 header.");
    }

    // Parse standard Papagayo v1 text hierarchy: voices -> phrases -> words -> keyframes
    let ptr = 1;
    const soundPath = (lines[ptr++] || "").trim();
    const fps = Math.max(1, Number((lines[ptr++] || "24").trim()) || 24);
    const totalFrames = Math.max(24, Number((lines[ptr++] || "192").trim()) || 192);
    const voiceCount = Math.max(1, Number((lines[ptr++] || "1").trim()) || 1);
    const duration = totalFrames / fps;

    const parsedChars = [];
    const parsedSentences = [];
    const palette = [
      { skin: "#e8be9e", hair: "#2f241f", shirt: "#34526b", key: "alex" },
      { skin: "#c58d68", hair: "#1f191a", shirt: "#7f3f39", key: "maya" }
    ];

    for (let vc = 0; vc < voiceCount && ptr < lines.length; vc++) {
      const name = (lines[ptr++] || `Voice ${vc + 1}`).trim() || `Voice ${vc + 1}`;
      const fullText = (lines[ptr++] || "").trim();
      const phraseCount = Math.max(0, Number((lines[ptr++] || "0").trim()) || 0);
      const pal = palette[vc % palette.length];
      const charId = uid("char");
      const rawSegs = [];
      const phrases = [];

      for (let pc = 0; pc < phraseCount && ptr < lines.length; pc++) {
        const pText = (lines[ptr++] || "").trim();
        const pStart = (Number((lines[ptr++] || "0").trim()) || 0) / fps;
        const pEnd = (Number((lines[ptr++] || "0").trim()) || 0) / fps;
        const wCount = Math.max(0, Number((lines[ptr++] || "0").trim()) || 0);
        const words = [];

        for (let wc = 0; wc < wCount && ptr < lines.length; wc++) {
          const wLine = (lines[ptr++] || "").trim().split(/\s+/);
          const wText = wLine[0] || "";
          const wStart = (Number(wLine[1]) || 0) / fps;
          const wEnd = Math.max(wStart + 0.04, (Number(wLine[2]) || 0) / fps);
          const phCount = Math.max(0, Number(wLine[3]) || 0);
          words.push({ id: uid("w"), start: wStart, end: wEnd, text: wText });

          const keyframes = [];
          for (let kc = 0; kc < phCount && ptr < lines.length; kc++) {
            const kLine = (lines[ptr++] || "").trim().split(/\s+/);
            const kTime = (Number(kLine[0]) || 0) / fps;
            const kLabel = (kLine[1] || "rest").toLowerCase();
            const vId = VISEME_BY_CODE.get(kLabel)?.id ?? RHUBARB_TO_VISEME[kLabel.toUpperCase()] ?? 0;
            keyframes.push({ time: kTime, visemeId: vId, word: wText });
          }
          for (let ki = 0; ki < keyframes.length; ki++) {
            const st = keyframes[ki].time;
            const en = ki < keyframes.length - 1 ? keyframes[ki + 1].time : wEnd;
            if (en > st + 0.008) {
              rawSegs.push({ id: uid("v"), start: st, end: en, visemeId: keyframes[ki].visemeId, intensity: 1.0, word: wText });
            }
          }
        }
        phrases.push({ id: uid("p"), start: pStart, end: Math.max(pStart + 0.05, pEnd), text: pText, words });
      }

      const charObj = {
        id: charId, name, skin: pal.skin, hair: pal.hair, shirt: pal.shirt, assetKey: pal.key,
        mouthScale: 1.0, mouthX: 0, mouthY: 52, blinkInterval: 3.4,
        customAssets: null, isBlinking: false, nextBlinkAt: 1.5 + Math.random() * 2.5,
        visemes: rawSegs
      };
      parsedChars.push(charObj);
      if (fullText || phrases.length) {
        parsedSentences.push({
          id: uid("s"),
          charId,
          start: phrases[0]?.start ?? 0.2,
          end: phrases[phrases.length - 1]?.end ?? Math.max(0.6, duration - 0.2),
          text: fullText || phrases.map((p) => p.text).join(" "),
          phrases
        });
      }
    }

    pushHistory();
    STATE.projectName = filename.replace(/\.pgo$/i, "");
    STATE.audioName = soundPath.split(/[\\/]/).pop() || STATE.audioName;
    STATE.fps = fps;
    STATE.duration = duration;
    STATE.characters = parsedChars;
    STATE.characters.forEach(normalizeCharacterVisemes);
    STATE.sentences = parsedSentences;
    STATE.activeCharacterId = parsedChars[0]?.id || "";
    STATE.selectedSegment = null;
    STATE.manualBlinks = [];
    STATE.characters.forEach(ensureCharacterShape);
    finishProjectLoad();
    return { hybrid: false, voices: parsedChars.length };
  }

  /** Reuses @BM-02 speech detector + @BM-03 aligner + @BM-06 timeline with zero duplication. */

  /** A project file holds no audio, so the old track is replaced with silence of the right length. */
  function finishProjectLoad() {
    AUDIO_ENGINE.use(AUDIO_ENGINE.silence(STATE.duration), STATE.audioName, false);
    STATE.selectedSegment = null;
    STATE.selectionRange = null;
    STATE.playhead = 0;
    collectUnknownWords();
    fitTimelineToView();
    syncAllUI();
  }
