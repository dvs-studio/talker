  // @BM-19: AUDIO STUDIO BRIDGE. One file holds the audio and the timed lines ("lipsync-bridge", version 1).
  const bytesToBase64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };

  async function sendToAudioStudio() {
    if (blockedByLock() || !AUDIO_ENGINE.buffer) return;
    const wav = new Uint8Array(await encodeWavBlob(AUDIO_ENGINE.buffer).arrayBuffer());
    const cues = STATE.sentences.map((s) => ({ id: s.id, character: STATE.characters.find((c) => c.id === s.charId)?.name || "Speaker", text: s.text, start: s.start, end: s.end }));
    const bridge = { format: "lipsync-bridge", version: 1, from: "lip-sync-studio", name: STATE.projectName, cues, audio: { mime: "audio/wav", data: bytesToBase64(wav) } };
    downloadBlob(new Blob([JSON.stringify(bridge)], { type: "application/json" }), `${safeFileName(STATE.projectName)}.lsbridge.json`);
    makeToast("Saved. Import this file in Audio Studio.", "success");
  }

  /**
   * Replaces the audio and retimes lines by id. Shapes of a line that only moved are stretched with it,
   * so hand edits survive; new or reworded lines are aligned afresh.
   */
  function applyBridgeCues(cues) {
    const nameOf = (id) => STATE.characters.find((c) => c.id === id)?.name.toLowerCase();
    const before = new Map(STATE.sentences.map((s) => [s.id, { ...s }]));
    const moved = new Map(), fresh = [], sentences = [];
    for (const cue of cues) {
      const start = Math.max(0, Number(cue.start) || 0), end = Math.max(start + 0.1, Number(cue.end) || 0);
      const old = before.get(cue.id);
      const same = old && old.text === cue.text && nameOf(old.charId) === String(cue.character).toLowerCase();
      if (same) {
        const map = (t) => Number((start + (clamp(t, old.start, old.end) - old.start) * (end - start) / Math.max(0.001, old.end - old.start)).toFixed(4));
        moved.set(old.id, { old, map });
        sentences.push({ ...old, start, end, phrases: (old.phrases || []).map((p) => ({ ...p, start: map(p.start), end: map(p.end), words: (p.words || []).map((w) => ({ ...w, start: map(w.start), end: map(w.end) })) })) });
      } else {
        const s = { id: old ? old.id : uid("s"), charId: ensureCharacterByName(cue.character).id, start, end, text: String(cue.text || ""), phrases: [] };
        fresh.push(s);
        sentences.push(s);
      }
    }
    const owner = (charId, t) => [...before.values()].find((s) => s.charId === charId && t >= s.start && t < s.end);
    for (const char of STATE.characters) {
      const segs = [];
      for (const seg of char.visemes || []) {
        if (seg.visemeId === 0 && !seg.word) continue; // rests are rebuilt when tiling
        const o = owner(char.id, (seg.start + seg.end) / 2);
        const m = o && moved.get(o.id);
        if (m) segs.push({ ...seg, start: m.map(seg.start), end: m.map(seg.end) });
        else if (!o) segs.push({ ...seg });
      }
      STATE.manualBlinks.filter((b) => b.charId === char.id).forEach((b) => { const m = moved.get(owner(char.id, b.time)?.id); if (m) b.time = m.map(b.time); });
      for (const s of fresh.filter((f) => f.charId === char.id)) segs.push(...placeCue(s));
      tileVisemes(char, segs.filter((g) => g.start < STATE.duration).map((g) => ({ ...g, end: Math.min(g.end, STATE.duration) })), STATE.duration);
    }
    STATE.sentences = sentences.sort((a, b) => a.start - b.start);
    return { moved: moved.size, fresh: fresh.length, removed: before.size - cues.filter((c) => before.has(c.id)).length };
  }

  async function bringBackFromAudioStudio(file) {
    if (blockedByLock()) return;
    let bridge, decoded;
    try {
      bridge = JSON.parse(await file.text());
      if (bridge.format !== "lipsync-bridge" || bridge.version !== 1) throw new Error("not an Audio Studio file");
      const bytes = Uint8Array.from(atob(bridge.audio.data), (c) => c.charCodeAt(0));
      decoded = await AUDIO_ENGINE.decode(new Blob([bytes]));
    } catch (err) { makeToast(`Could not read ${file.name}: ${err.message}`, "error"); return; }
    pushHistory();
    setLiveVoice(false);
    TAKES.clear();
    AUDIO_ENGINE.use(decoded, `${bridge.name || "studio"}.wav`);
    const cues = bridge.cues || [];
    STATE.duration = Math.max(STATE.duration, ...cues.map((c) => Number(c.end) || 0));
    let message = "Audio replaced. The file had no lines, so your script was left as it was.";
    if (cues.length) {
      const r = applyBridgeCues(cues);
      message = `Brought back: ${r.moved} line${r.moved === 1 ? "" : "s"} retimed, ${r.fresh} new or reworded, ${r.removed} removed. Undo reverses it.`;
    }
    STATE.selectedSegment = null;
    STATE.selectionRange = null;
    collectUnknownWords();
    fitTimelineToView();
    syncAllUI();
    makeToast(message, "success");
  }

