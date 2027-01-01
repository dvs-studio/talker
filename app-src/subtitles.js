  // @BM-15: UNIVERSAL SUBTITLE TRANSPOSER
  const isJson = (t) => { try { JSON.parse(t); return true; } catch (_) { return false; } };
  function detectSubtitleFormat(rawText, filename = "") {
    const ext = String(filename || "").toLowerCase().split(".").pop();
    const t = String(rawText || "").trim();
    if (!t) return "txt";
    if (ext === "json" || (/^[[{]/.test(t) && isJson(t))) return "json"; // "[00:01]" and "{1}{24}" are not JSON
    if (ext === "vtt" || /^WEBVTT\b/i.test(t)) return "vtt";
    if (ext === "ass" || ext === "ssa" || /\[Script Info\]|Dialogue:\s*\d+/i.test(t)) return "ass";
    if (ext === "ttml" || ext === "xml" || /<tt[\s>]|<p\s+begin=/i.test(t)) return "ttml";
    if (ext === "sub" || /^\{\d+\}\{\d+\}/.test(t)) return "sub";
    if (ext === "lrc" || /^\[\d{1,2}:\d{2}(?:\.\d+)?\]/m.test(t)) return "lrc";
    if (ext === "sbv" || /^\d+:\d{2}:\d{2}\.\d+,\d+:\d{2}:\d{2}\.\d+/m.test(t)) return "sbv";
    if (ext === "srt" || /\d{2}:\d{2}:\d{2},\d{3}\s*-->\s*\d{2}:\d{2}:\d{2},\d{3}/.test(t)) return "srt";
    if (/\d{1,2}:\d{2}(?::\d{2})?[.,]\d+\s*-->\s*/.test(t)) return "vtt";
    return "txt";
  }

  function parseSubTimestamp(ts) {
    const clean = String(ts || "").trim().replace(",", ".");
    const parts = clean.split(":").map((p) => parseFloat(p) || 0);
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return parts[0] || 0;
  }

  function splitSpeakerPrefix(line) {
    const vMatch = line.match(/^<v\s+([^>]+)>\s*(.*)$/i);
    if (vMatch) return { charName: vMatch[1].trim(), text: vMatch[2].trim() };
    const bMatch = line.match(/^\{([^}]+)\}\s*(?:\[[^\]]+\]\s*)?(.*)$/);
    if (bMatch) return { charName: bMatch[1].trim(), text: bMatch[2].trim() };
    const cMatch = line.match(/^([A-Za-z][A-Za-z0-9 _.-]{0,22}):\s+(.+)$/);
    if (cMatch) return { charName: cMatch[1].trim(), text: cMatch[2].trim() };
    return { charName: getActiveCharacter()?.name || "Speaker", text: line.trim() };
  }

  function parseSubtitlesToCues(rawText, filename = "", fps = STATE.fps) {
    const format = detectSubtitleFormat(rawText, filename);
    const cues = [];
    const text = String(rawText || "").replace(/\r\n/g, "\n").trim();

    if (format === "json") {
      try {
        const parsed = JSON.parse(text);
        const arr = Array.isArray(parsed) ? parsed : (parsed.cues || parsed.subtitles || parsed.entries || []);
        for (const item of arr) {
          const st = Number(item.start ?? item.begin ?? item.from ?? 0);
          const en = Number(item.end ?? item.to ?? st + 2.0);
          const rawLine = String(item.text || item.line || "");
          const { cleanText, effects } = extractEffectsAndCleanText(rawLine);
          cues.push({ charName: item.character || item.speaker || item.charName || "Alex", start: st, end: Math.max(st + 0.15, en), text: cleanText, effects });
        }
      } catch (_) {}
    } else if (format === "srt" || format === "vtt") {
      const blocks = text.replace(/^WEBVTT[^\n]*\n+/i, "").split(/\n\s*\n/);
      for (const blk of blocks) {
        const lines = blk.split("\n").map((l) => l.trim()).filter(Boolean);
        const tIdx = lines.findIndex((l) => l.includes("-->"));
        if (tIdx < 0) continue;
        const [lTs, rTs] = lines[tIdx].split("-->").map((s) => s.trim().split(/\s+/)[0]);
        const st = parseSubTimestamp(lTs);
        const en = Math.max(st + 0.15, parseSubTimestamp(rTs));
        const body = lines.slice(tIdx + 1).join(" ").replace(/<\/?(?!laugh|sigh|gasp|chuckle|cough|pause|whisper|shout)[a-z][^>]*>/gi, "");
        const sp = splitSpeakerPrefix(body);
        const { cleanText, effects } = extractEffectsAndCleanText(sp.text);
        if (cleanText || effects.length) cues.push({ charName: sp.charName, start: st, end: en, text: cleanText, effects });
      }
    } else if (format === "ass") {
      for (const line of text.split("\n")) {
        if (!/^Dialogue:/i.test(line.trim())) continue;
        const parts = line.replace(/^Dialogue:\s*/i, "").split(",");
        if (parts.length < 10) continue;
        const st = parseSubTimestamp(parts[1]);
        const en = Math.max(st + 0.15, parseSubTimestamp(parts[2]));
        const named = parts[4].trim() || (parts[3].trim() !== "Default" ? parts[3].trim() : "");
        const sp = named ? { charName: named, text: null } : null;
        const speaker = named;
        const body = parts.slice(9).join(",").replace(/\{[^}]*\}/g, "").replace(/\\N/gi, " ").trim();
        const { cleanText, effects } = extractEffectsAndCleanText(body);
        const split = sp ? { charName: speaker, text: cleanText } : splitSpeakerPrefix(cleanText);
        if (cleanText || effects.length) cues.push({ charName: split.charName, start: st, end: en, text: split.text, effects });
      }
    } else if (format === "lrc") {
      const items = [];
      for (const line of text.split("\n")) {
        const m = line.match(/^\[(\d{1,2}:\d{2}(?:\.\d+)?)\]\s*(.*)$/);
        if (m) items.push({ start: parseSubTimestamp(m[1]), body: m[2].trim() });
      }
      for (let i = 0; i < items.length; i++) {
        const st = items[i].start;
        const en = i < items.length - 1 ? Math.max(st + 0.2, items[i + 1].start) : st + 2.5;
        const sp = splitSpeakerPrefix(items[i].body);
        const { cleanText, effects } = extractEffectsAndCleanText(sp.text);
        if (cleanText || effects.length) cues.push({ charName: sp.charName, start: st, end: en, text: cleanText, effects });
      }
    } else if (format === "sbv") {
      const blocks = text.split(/\n\s*\n/);
      for (const blk of blocks) {
        const lines = blk.split("\n").map((l) => l.trim()).filter(Boolean);
        if (lines.length < 2 || !lines[0].includes(",")) continue;
        const [lTs, rTs] = lines[0].split(",");
        const st = parseSubTimestamp(lTs);
        const en = Math.max(st + 0.15, parseSubTimestamp(rTs));
        const sp = splitSpeakerPrefix(lines.slice(1).join(" "));
        const { cleanText, effects } = extractEffectsAndCleanText(sp.text);
        if (cleanText || effects.length) cues.push({ charName: sp.charName, start: st, end: en, text: cleanText, effects });
      }
    } else if (format === "sub") {
      for (const line of text.split("\n")) {
        const m = line.match(/^\{(\d+)\}\{(\d+)\}(.*)$/);
        if (!m) continue;
        const st = Number(m[1]) / fps;
        const en = Math.max(st + 0.15, Number(m[2]) / fps);
        const sp = splitSpeakerPrefix(m[3].replace(/\|/g, " "));
        const { cleanText, effects } = extractEffectsAndCleanText(sp.text);
        if (cleanText || effects.length) cues.push({ charName: sp.charName, start: st, end: en, text: cleanText, effects });
      }
    } else if (format === "ttml") {
      const re = /<p[^>]*begin="([^"]+)"[^>]*end="([^"]+)"[^>]*>([\s\S]*?)<\/p>/gi;
      let m;
      while ((m = re.exec(text)) !== null) {
        const st = parseTimerValue(m[1], "s", fps);
        const en = Math.max(st + 0.15, parseTimerValue(m[2], "s", fps));
        const body = m[3].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        const sp = splitSpeakerPrefix(body);
        const { cleanText, effects } = extractEffectsAndCleanText(sp.text);
        if (cleanText || effects.length) cues.push({ charName: sp.charName, start: st, end: en, text: cleanText, effects });
      }
    } else {
      // Plain transcript / fallback
      let cursor = 0;
      for (const line of text.split("\n")) {
        const tr = line.trim();
        if (!tr) continue;
        const sp = splitSpeakerPrefix(tr);
        const { cleanText, effects } = extractEffectsAndCleanText(sp.text);
        const dur = Math.max(1.2, cleanText.split(/\s+/).length * 0.42);
        cues.push({ charName: sp.charName, start: Number(cursor.toFixed(2)), end: Number((cursor + dur).toFixed(2)), text: cleanText, effects });
        cursor += dur + 0.2;
      }
    }
    return { format, cues };
  }

  function fmtSrtTime(sec, sep = ",") {
    const total = Math.round(Math.max(0, sec) * 1000);
    const h = Math.floor(total / 3600000);
    const m = Math.floor((total % 3600000) / 60000);
    const r = Math.floor((total % 60000) / 1000);
    const ms = total % 1000;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}${sep}${String(ms).padStart(3, "0")}`;
  }

  function fmtAssTime(sec) {
    const total = Math.round(Math.max(0, sec) * 100);
    const h = Math.floor(total / 360000);
    const m = Math.floor((total % 360000) / 6000);
    const r = Math.floor((total % 6000) / 100);
    const cs = total % 100;
    return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
  }

  function serializeCuesToSubtitle(format = "srt", fps = STATE.fps) {
    const rows = STATE.sentences.map((s) => {
      const ch = STATE.characters.find((c) => c.id === s.charId);
      return { charName: ch ? ch.name : "Alex", start: s.start, end: s.end, text: String(s.text || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() };
    }).filter((r) => r.text);

    if (format === "srt") {
      return rows.map((r, i) => `${i + 1}\n${fmtSrtTime(r.start, ",")} --> ${fmtSrtTime(r.end, ",")}\n${r.charName}: ${r.text}`).join("\n\n") + "\n";
    }
    if (format === "vtt") {
      return "WEBVTT\n\n" + rows.map((r) => `${fmtSrtTime(r.start, ".")} --> ${fmtSrtTime(r.end, ".")}\n<v ${r.charName}>${r.text}`).join("\n\n") + "\n";
    }
    if (format === "ass") {
      const head = "[Script Info]\nScriptType: v4.00+\nTitle: Lip Sync Studio Export\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n";
      return head + rows.map((r) => `Dialogue: 0,${fmtAssTime(r.start)},${fmtAssTime(r.end)},Default,${r.charName},0,0,0,,${r.text}`).join("\n") + "\n";
    }
    if (format === "lrc") {
      return rows.map((r) => {
        const total = Math.round(Math.max(0, r.start) * 100);
        const m = Math.floor(total / 6000);
        const s = ((total % 6000) / 100).toFixed(2).padStart(5, "0");
        return `[${String(m).padStart(2, "0")}:${s}]${r.charName}: ${r.text}`;
      }).join("\n") + "\n";
    }
    if (format === "sbv") {
      return rows.map((r) => `${fmtSrtTime(r.start, ".")},${fmtSrtTime(r.end, ".")}\n${r.charName}: ${r.text}`).join("\n\n") + "\n";
    }
    if (format === "sub") {
      return rows.map((r) => `{${Math.round(r.start * fps)}}{${Math.round(r.end * fps)}}${r.charName}: ${r.text}`).join("\n") + "\n";
    }
    if (format === "ttml") {
      const body = rows.map((r) => `      <p begin="${r.start.toFixed(3)}s" end="${r.end.toFixed(3)}s">${escapeHtml(r.charName)}: ${escapeHtml(r.text)}</p>`).join("\n");
      return `<?xml version="1.0" encoding="UTF-8"?>\n<tt xmlns="http://www.w3.org/ns/ttml">\n  <body>\n    <div>\n${body}\n    </div>\n  </body>\n</tt>\n`;
    }
    if (format === "json") {
      return JSON.stringify({ schema: "lip-sync-studio-subtitles-v1", fps, cues: rows }, null, 2);
    }
    return rows.map((r) => `${r.charName}: ${r.text}`).join("\n") + "\n";
  }

  function refreshSubtitleImportPreview(rawText, filename = "") {
    const { format, cues } = parseSubtitlesToCues(rawText, filename, STATE.fps);
    STATE.subtitleDetectedFormat = format;
    const lbl = document.getElementById("subModalDetectLabel");
    if (lbl) lbl.textContent = `Detected: ${format.toUpperCase()} (${cues.length} cue${cues.length === 1 ? "" : "s"})`;
    const badge = document.getElementById("subtitleDetectedBadge");
    if (badge) badge.textContent = `Last: ${format.toUpperCase()}`;
    const prev = document.getElementById("subModalPreview");
    if (prev) {
      if (!cues.length) {
        prev.textContent = "No cues detected yet.";
      } else {
        prev.textContent = cues.map((c) => `{${c.charName}} [s=${c.start.toFixed(2)}-E=${c.end.toFixed(2)}] ${c.text}`).join("\n");
      }
    }
  }

