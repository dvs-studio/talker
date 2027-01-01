  // @BM-12: SPECIALIZED BLINK KEYFRAME ENGINE (TYPE 1 & TYPE 2)
  /** Case-insensitive normalizer for Type 1 unified blink switch labels. */
  function normalizeBlinkToken(token, outCase = "blink") {
    const low = String(token || "").trim().toLowerCase();
    if (low === "blink" || low === "closed" || low === "both") {
      if (outCase === "BLINK") return "BLINK";
      if (outCase === "Blink") return "Blink";
      return "blink";
    }
    return outCase === "BLINK" ? "OPEN" : outCase === "Blink" ? "Open" : "open";
  }

  /** Type 1: Unified single-track blink keyframes (case-insensitive normalization). */
  function generateType1BlinkKeyframes(char, fps = STATE.fps, cfg = STATE.blinkConfig) {
    const dur = Math.max(1.0, STATE.duration);
    const cadence = Math.max(1.2, Number(cfg.type1Cadence) || 3.2);
    const holdFrames = Math.max(1, Math.round(cfg.type1HoldFrames || 3));
    const closedLabel = normalizeBlinkToken("blink", cfg.type1Case || "blink");
    const openLabel = normalizeBlinkToken("open", cfg.type1Case || "blink");

    const events = [];
    // Deterministic seeded auto-blinks
    let t = Math.min(dur * 0.4, 1.15);
    while (t < dur - 0.12) {
      events.push({ time: Number(t.toFixed(4)), holdFrames, source: "auto" });
      t += cadence;
    }
    // Merge manual markers (both / left / right unified into Type 1 blink)
    for (const mb of STATE.manualBlinks) {
      if (mb.charId === char.id) {
        events.push({ time: Number(mb.time.toFixed(4)), holdFrames: mb.holdFrames || holdFrames, source: "manual" });
      }
    }
    events.sort((a, b) => a.time - b.time);

    const keyframes = [{ frame: 1, time: 0, state: openLabel, normalized: "open" }];
    for (const ev of events) {
      const fStart = Math.max(1, Math.round(ev.time * fps) + 1);
      const fEnd = Math.min(Math.round(dur * fps) + 1, fStart + ev.holdFrames);
      keyframes.push({ frame: fStart, time: Number((fStart - 1) / fps), state: closedLabel, normalized: "blink", source: ev.source });
      keyframes.push({ frame: fEnd, time: Number((fEnd - 1) / fps), state: openLabel, normalized: "open", source: ev.source });
    }
    keyframes.sort((a, b) => a.frame - b.frame);
    // Deduplicate identical consecutive frames
    const deduped = [];
    for (const kf of keyframes) {
      if (deduped.length && deduped[deduped.length - 1].frame === kf.frame) deduped[deduped.length - 1] = kf;
      else deduped.push(kf);
    }
    return deduped;
  }

  /** Type 2: Split blinkL + blinkR independent eyelid keyframe tracks with stagger & winks. */
  function generateType2BlinkKeyframes(char, fps = STATE.fps, cfg = STATE.blinkConfig) {
    const dur = Math.max(1.0, STATE.duration);
    const cadence = Math.max(1.2, Number(cfg.type2Cadence) || 3.4);
    const holdFrames = Math.max(1, Math.round(cfg.type2HoldFrames || 3));
    const staggerSec = clamp(Number(cfg.type2StaggerMs) || 25, 0, 150) / 1000;

    const eventsL = [];
    const eventsR = [];
    let t = Math.min(dur * 0.4, 1.25);
    let idx = 0;
    while (t < dur - 0.14) {
      const delayR = (idx % 2 === 0 ? 1 : -1) * staggerSec;
      eventsL.push({ time: clamp(t, 0, dur), holdFrames, source: "auto" });
      eventsR.push({ time: clamp(t + delayR, 0, dur), holdFrames, source: "auto" });
      t += cadence;
      idx++;
    }
    for (const mb of STATE.manualBlinks) {
      if (mb.charId !== char.id) continue;
      if (mb.kind === "both" || mb.kind === "left") eventsL.push({ time: mb.time, holdFrames: mb.holdFrames || holdFrames, source: "manual" });
      if (mb.kind === "both" || mb.kind === "right") eventsR.push({ time: mb.time, holdFrames: mb.holdFrames || holdFrames, source: "manual" });
    }

    const buildTrack = (events, closedName, openName) => {
      events.sort((a, b) => a.time - b.time);
      const out = [{ frame: 1, time: 0, state: openName }];
      for (const ev of events) {
        const fStart = Math.max(1, Math.round(ev.time * fps) + 1);
        const fEnd = Math.min(Math.round(dur * fps) + 1, fStart + ev.holdFrames);
        out.push({ frame: fStart, time: Number(((fStart - 1) / fps).toFixed(4)), state: closedName, source: ev.source });
        out.push({ frame: fEnd, time: Number(((fEnd - 1) / fps).toFixed(4)), state: openName, source: ev.source });
      }
      out.sort((a, b) => a.frame - b.frame);
      const dedup = [];
      for (const kf of out) {
        if (dedup.length && dedup[dedup.length - 1].frame === kf.frame) dedup[dedup.length - 1] = kf;
        else dedup.push(kf);
      }
      return dedup;
    };

    return {
      blinkL: buildTrack(eventsL, "blinkL", "openL"),
      blinkR: buildTrack(eventsR, "blinkR", "openR")
    };
  }

  function exportBlinkType1(format) {
    const targetId = document.getElementById("exportCharSelect").value || STATE.activeCharacterId;
    const char = STATE.characters.find((c) => c.id === targetId) || getActiveCharacter();
    if (!char) return;
    const kfs = generateType1BlinkKeyframes(char, STATE.fps, STATE.blinkConfig);
    const base = `${STATE.projectName}_${char.name}_blink_type1`.replace(/[^a-zA-Z0-9._-]/g, "_");
    if (format === "dat") {
      const content = ["MohoSwitch1", ...kfs.map((k) => `${k.frame} ${k.state}`)].join("\n") + "\n";
      downloadBlob(new Blob([content], { type: "text/plain;charset=utf-8" }), `${base}.dat`);
    } else if (format === "tsv") {
      const content = ["frame\ttime_sec\tstate\tnormalized", ...kfs.map((k) => `${k.frame}\t${k.time.toFixed(4)}\t${k.state}\t${k.normalized}`)].join("\n") + "\n";
      downloadBlob(new Blob([content], { type: "text/tab-separated-values;charset=utf-8" }), `${base}.tsv`);
    } else {
      const payload = { schema: "lip-sync-studio-blink-type1", caseInsensitive: true, character: char.name, fps: STATE.fps, duration: STATE.duration, keyframes: kfs };
      downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }), `${base}.json`);
    }
    makeToast(`Exported Type 1 unified blink (.${format}).`, "success");
  }

  function exportBlinkType2(format) {
    const targetId = document.getElementById("exportCharSelect").value || STATE.activeCharacterId;
    const char = STATE.characters.find((c) => c.id === targetId) || getActiveCharacter();
    if (!char) return;
    const tracks = generateType2BlinkKeyframes(char, STATE.fps, STATE.blinkConfig);
    const base = `${STATE.projectName}_${char.name}_blinkLR_type2`.replace(/[^a-zA-Z0-9._-]/g, "_");
    if (format === "dat") {
      const content = [
        "MohoSwitch1",
        "# track: blinkL",
        ...tracks.blinkL.map((k) => `${k.frame} ${k.state}`),
        "# track: blinkR",
        ...tracks.blinkR.map((k) => `${k.frame} ${k.state}`)
      ].join("\n") + "\n";
      downloadBlob(new Blob([content], { type: "text/plain;charset=utf-8" }), `${base}.dat`);
    } else if (format === "tsv") {
      const frameSet = new Set([...tracks.blinkL.map((k) => k.frame), ...tracks.blinkR.map((k) => k.frame)]);
      const sortedFrames = Array.from(frameSet).sort((a, b) => a - b);
      let stL = "openL", stR = "openR";
      const mapL = new Map(tracks.blinkL.map((k) => [k.frame, k.state]));
      const mapR = new Map(tracks.blinkR.map((k) => [k.frame, k.state]));
      const rows = ["frame\ttime_sec\tblinkL\tblinkR"];
      for (const f of sortedFrames) {
        if (mapL.has(f)) stL = mapL.get(f);
        if (mapR.has(f)) stR = mapR.get(f);
        rows.push(`${f}\t${((f - 1) / STATE.fps).toFixed(4)}\t${stL}\t${stR}`);
      }
      downloadBlob(new Blob([rows.join("\n") + "\n"], { type: "text/tab-separated-values;charset=utf-8" }), `${base}.tsv`);
    } else {
      const payload = { schema: "lip-sync-studio-blink-type2", character: char.name, fps: STATE.fps, duration: STATE.duration, staggerMs: STATE.blinkConfig.type2StaggerMs, tracks };
      downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }), `${base}.json`);
    }
    makeToast(`Exported Type 2 split blinkL+blinkR (.${format}).`, "success");
  }

  function addManualBlink(kind) {
    const c = getActiveCharacter();
    if (!c || blockedByLock()) return;
    pushHistory();
    STATE.manualBlinks.push({ id: uid("mb"), charId: c.id, time: Number(STATE.playhead.toFixed(4)), kind, holdFrames: STATE.blinkConfig.type1HoldFrames || 3 });
    updateManualBlinkUI();
  }

  function updateManualBlinkUI() {
    const n = STATE.manualBlinks.length;
    $("manualBlinkCount").textContent = `${n} marker${n === 1 ? "" : "s"}`;
  }

  function setTimelineTool(tool) {
    STATE.timelineTool = tool;
    for (const [id, name] of [["toolSelect", "select"], ["toolEdit", "edit"], ["toolPan", "pan"]]) {
      const b = document.getElementById(id);
      if (b) b.setAttribute("aria-pressed", String(tool === name));
    }
    tlCanvas.style.cursor = tool === "pan" ? "grab" : tool === "edit" ? "ew-resize" : "pointer";
  }

  function updateSelectionUI() {
    const r = document.getElementById("selectionReadout");
    const playBtn = document.getElementById("btnPlaySelection");
    const editBtn = document.getElementById("btnEditShape");
    if (STATE.selectionRange) {
      const len = Math.max(0, STATE.selectionRange.end - STATE.selectionRange.start);
      r.textContent = `${STATE.selectionRange.label} · ${formatUnit(len)}`;
    } else r.textContent = "";
    playBtn.disabled = !STATE.selectionRange;
    editBtn.disabled = !STATE.selectedSegment || isEditingLocked();
  }

  function playSelectionRangeImmediate(range) {
    if (!range) return;
    STATE.selectionRange = range;
    STATE.playingSelectionOnly = true;
    STATE.playhead = range.start;
    AUDIO_ENGINE.play(range.start);
    updateSelectionUI();
    updateTransportButtons();
    updateTimecode();
  }

  function swapSelectedSegment(dir) {
    if (blockedByLock()) return;
    if (!STATE.selectedSegment) return;
    const char = STATE.characters.find((c) => c.id === STATE.selectedSegment.charId);
    if (!char) return;
    const i = STATE.selectedSegment.index;
    const j = i + dir;
    if (j < 0 || j >= char.visemes.length) return;
    pushHistory();
    const a = char.visemes[i], b = char.visemes[j];
    const tmpId = a.visemeId, tmpInt = a.intensity, tmpWord = a.word;
    a.visemeId = b.visemeId; a.intensity = b.intensity; a.word = b.word;
    b.visemeId = tmpId; b.intensity = tmpInt; b.word = tmpWord;
    STATE.selectedSegment = { charId: char.id, index: j };
    updateSegmentInspector();
  }

  function scaleSelectedSegmentSpan(factor) {
    if (blockedByLock()) return;
    if (!STATE.selectedSegment) return;
    const char = STATE.characters.find((c) => c.id === STATE.selectedSegment.charId);
    if (!char) return;
    const i = STATE.selectedSegment.index;
    const seg = char.visemes[i];
    if (!seg) return;
    pushHistory();
    const curDur = seg.end - seg.start;
    const nextDur = clamp(curDur * factor, 0.04, Math.min(2.5, STATE.duration * 0.5));
    const delta = nextDur - curDur;
    if (i < char.visemes.length - 1) {
      const right = char.visemes[i + 1];
      const maxDelta = Math.max(0, right.end - right.start - 0.03);
      const applied = clamp(delta, -Math.max(0, curDur - 0.04), maxDelta);
      seg.end = Number((seg.end + applied).toFixed(4));
      right.start = seg.end;
    } else if (i > 0) {
      const left = char.visemes[i - 1];
      const applied = clamp(delta, -Math.max(0, curDur - 0.04), Math.max(0, left.end - left.start - 0.03));
      seg.start = Number((seg.start - applied).toFixed(4));
      left.end = seg.start;
    }
    normalizeCharacterVisemes(char);
    updateSegmentInspector();
  }

