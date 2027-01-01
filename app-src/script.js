  // @BM-13: CONTROL SCRIPT
  function ensureCharacterByName(name) {
    const clean = String(name || "").trim();
    if (!clean) return getActiveCharacter();
    const existing = STATE.characters.find((c) => c.name.toLowerCase() === clean.toLowerCase());
    if (existing) return existing;
    const ch = newCharacter(clean, STATE.characters.length);
    STATE.characters.push(ch);
    normalizeCharacterVisemes(ch);
    return ch;
  }

  function parseTimerValue(raw, defaultUnit = STATE.timeDisplayUnit, fps = STATE.fps) {
    const s = String(raw || "").trim().replace(/^(?:s|e)\s*=\s*/i, "");
    if (!s) return 0;
    const lower = s.toLowerCase();
    if (lower.endsWith("ms")) return Math.max(0, (parseFloat(lower) || 0) / 1000);
    if (lower.endsWith("s")) return Math.max(0, parseFloat(lower) || 0);
    if (lower.endsWith("f")) return Math.max(0, (parseFloat(lower) || 0) / fps);
    if (s.includes(":")) {
      const parts = s.replace(",", ".").split(":").map((p) => parseFloat(p) || 0);
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
      if (parts.length === 2) return parts[0] * 60 + parts[1];
    }
    const num = parseFloat(s);
    if (!Number.isFinite(num)) return 0;
    if (defaultUnit === "f") return Math.max(0, num / fps);
    return Math.max(0, num);
  }

  function parseControlScript(rawText, fps = STATE.fps) {
    const lines = String(rawText || "").split(/\r?\n/);
    const cues = [];
    const re = /^\s*\{([^}]+)\}\s*\[([^\]]+)\]\s*(.*)$/;
    let cursor = 0;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const m = trimmed.match(re);
      if (m) {
        const charName = m[1].trim();
        const timerRaw = m[2].trim().replace(/[\u2012-\u2015\u2212]/g, "-"); // autocorrect turns "-" into a dash
        const bodyRaw = m[3].trim();
        const dashIdx = timerRaw.indexOf("-");
        let start = cursor;
        let end = cursor + 2.0;
        if (dashIdx >= 0) {
          const left = timerRaw.slice(0, dashIdx).trim();
          const right = timerRaw.slice(dashIdx + 1).trim();
          const hasSecHint = /[se]=|s$/i.test(left) || /[se]=|s$/i.test(right) || left.includes(".") || right.includes(".");
          const unitHint = hasSecHint ? "s" : STATE.timeDisplayUnit;
          start = parseTimerValue(left, unitHint, fps);
          end = parseTimerValue(right, unitHint, fps);
        } else {
          const hasSecHint = /[se]=|s$/i.test(timerRaw) || timerRaw.includes(".");
          start = parseTimerValue(timerRaw, hasSecHint ? "s" : STATE.timeDisplayUnit, fps);
          end = start + 2.0;
        }
        if (end <= start + 0.08) end = start + 0.5;
        const { cleanText, effects } = extractEffectsAndCleanText(bodyRaw);
        cues.push({ id: uid("cue"), charName, start: Number(start.toFixed(4)), end: Number(end.toFixed(4)), rawText: bodyRaw, text: cleanText, effects });
        cursor = end + 0.1;
      } else {
        // Plain fallback line assigned to active character
        const active = getActiveCharacter();
        const { cleanText, effects } = extractEffectsAndCleanText(trimmed);
        if (cleanText || effects.length) {
          cues.push({
            id: uid("cue"),
            charName: active ? active.name : "Alex",
            start: Number(cursor.toFixed(4)),
            end: Number((cursor + 2.2).toFixed(4)),
            rawText: trimmed,
            text: cleanText,
            effects
          });
          cursor += 2.3;
        }
      }
    }
    return cues;
  }

  function buildControlScriptFromSentences(sentences = STATE.sentences, unit = STATE.timeDisplayUnit) {
    return sentences.map((s) => {
      const ch = STATE.characters.find((c) => c.id === s.charId);
      const name = ch ? ch.name : "Alex";
      const tStart = unit === "f" ? `${Math.round(s.start * STATE.fps)}` : `s=${s.start.toFixed(2)}`;
      const tEnd = unit === "f" ? `${Math.round(s.end * STATE.fps)}` : `E=${s.end.toFixed(2)}`;
      const body = (s.text || "").trim();
      return `{${name}} [${tStart}-${tEnd}] ${body}`;
    }).join("\n");
  }

  function buildAfterScriptPlainText(sentences = STATE.sentences) {
    return sentences.map((s) => {
      const ch = STATE.characters.find((c) => c.id === s.charId);
      const clean = String(s.text || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (!clean) return "";
      return `${ch ? ch.name : "Speaker"}: ${clean}`;
    }).filter(Boolean).join("\n");
  }

  function renderAfterScript() {
    const box = $("afterScriptView");
    box.textContent = STATE.sentences.length ? "" : "No dialogue lines yet.";
    for (const s of STATE.sentences) {
      const clean = stripTags(s.text);
      if (!clean) continue;
      const ch = STATE.characters.find((c) => c.id === s.charId);
      const row = document.createElement("p");
      row.innerHTML = `<b style="color:${ch?.shirt || "#ffa53d"}">${escapeHtml(ch?.name || "Speaker")}</b>${escapeHtml(clean)}`;
      box.appendChild(row);
    }
  }

  function applyControlScriptToTimeline(rawText) {
    if (blockedByLock()) return;
    const cues = parseControlScript(rawText, STATE.fps);
    if (!cues.length) { makeToast("No lines found. Use: {Name} [s=0.0-E=2.5] words", "error"); return; }
    pushHistory();
    applyCues(cues);
    makeToast(`Applied ${cues.length} line${cues.length === 1 ? "" : "s"}.`, "success");
  }

  function applyCues(cues) {
    const maxEnd = Math.max(...cues.map((c) => c.end), 1);
    if (maxEnd > STATE.duration) extendDuration(maxEnd + 0.4);
    STATE.sentences = cues.map((c) => {
      const ch = ensureCharacterByName(c.charName);
      return { id: uid("s"), charId: ch.id, start: c.start, end: c.end, text: c.text || c.rawText || "", phrases: [] };
    });
    alignSentencesToTimeline();
    fitTimelineToView();
    syncAllUI();
  }

  /** Lengthens the project, padding the audio with silence. */
  function extendDuration(seconds) {
    if (seconds <= STATE.duration) return;
    const old = AUDIO_ENGINE.buffer;
    if (!old) { STATE.duration = seconds; return; }
    const longer = AUDIO_ENGINE.silence(seconds, old.sampleRate);
    longer.getChannelData(0).set(AUDIO_ENGINE.mono(old).subarray(0, longer.length));
    AUDIO_ENGINE.use(longer, STATE.audioName, Boolean(STATE.sessionAudio));
  }

  function toggleTimeDisplayUnit() {
    STATE.timeDisplayUnit = STATE.timeDisplayUnit === "s" ? "f" : "s";
    $("btnToggleTimeUnit").textContent = STATE.timeDisplayUnit === "f" ? "frames" : "sec";
    $("ttsStartUnitLbl").textContent = STATE.timeDisplayUnit;
    const inp = $("ttsStartInput");
    const sec = Number(inp.value) || 0;
    inp.step = STATE.timeDisplayUnit === "f" ? "1" : "0.05";
    inp.value = STATE.timeDisplayUnit === "f" ? String(Math.round(sec * STATE.fps)) : (sec / STATE.fps).toFixed(2);
    syncAllUI();
  }

  // Script Builder Wizard
  // Line builder
  function updateScriptWizardPreview() {
    const chSel = $("wizCharSelect");
    const frames = $("wizUnitSelect").value === "f";
    const st = parseFloat($("wizStartInput").value) || 0;
    const en = parseFloat($("wizEndInput").value) || (frames ? st + 48 : st + 2.5);
    const timer = frames ? `${Math.round(st)}-${Math.round(en)}` : `s=${st.toFixed(2)}-E=${en.toFixed(2)}`;
    $("wizPreviewLine").textContent = `{${chSel.options[chSel.selectedIndex]?.textContent || ""}} [${timer}] ${$("wizLineInput").value.trim()}`;
  }

  function openScriptWizard() {
    const chSel = $("wizCharSelect");
    chSel.innerHTML = options(STATE.characters.map((c) => [c.id, c.name]), STATE.activeCharacterId);
    const frames = STATE.timeDisplayUnit === "f";
    $("wizUnitSelect").value = STATE.timeDisplayUnit;
    $("wizStartInput").value = frames ? Math.round(STATE.playhead * STATE.fps) : STATE.playhead.toFixed(2);
    $("wizEndInput").value = frames ? Math.round((STATE.playhead + 2.5) * STATE.fps) : (STATE.playhead + 2.5).toFixed(2);
    const chips = $("wizEffectChips");
    chips.textContent = "";
    for (const tag of EFFECT_TAGS) {
      const b = el("button", { type: "button", class: "chip" }, `&lt;${tag}&gt;`);
      b.addEventListener("click", () => {
        const ta = $("wizLineInput");
        ta.value = `${ta.value}${ta.value && !ta.value.endsWith(" ") ? " " : ""}<${tag}> `;
        ta.focus();
        updateScriptWizardPreview();
      });
      chips.appendChild(b);
    }
    updateScriptWizardPreview();
    openModal("scriptWizardModal");
  }
