// @AS-08: VOICE TEST WINDOW (rotary dials, preview before applying) AND TEXT TO SPEECH
// key, label, min, max, step, default, unit
const DIALS = [
  ["pitch", "Pitch", -12, 12, 1, 0, " st"], ["speed", "Speed", 0.5, 2, 0.05, 1, "x"], ["low", "Low", -12, 12, 1, 0, " dB"], ["mid", "Middle", -12, 12, 1, 0, " dB"],
  ["high", "High", -12, 12, 1, 0, " dB"], ["robot", "Robot", 0, 100, 5, 0, "%"], ["radio", "Radio", 0, 100, 5, 0, "%"], ["tremolo", "Tremolo", 0, 100, 5, 0, "%"],
  ["echo", "Echo", 0, 100, 5, 0, "%"], ["echoTime", "Echo time", 0.05, 0.8, 0.05, 0.25, " s"], ["reverb", "Reverb", 0, 100, 5, 0, "%"], ["room", "Room size", 0.1, 1, 0.05, 0.6, ""]
];
const PRESETS = {
  Clean: {}, Deep: { pitch: -5, low: 3 }, Chipmunk: { pitch: 7 }, Robot: { robot: 90, high: 2 }, Telephone: { radio: 100 },
  Cave: { echo: 45, echoTime: 0.3, reverb: 55, room: 1 }, Alien: { pitch: 4, tremolo: 70, robot: 35, echo: 25, echoTime: 0.1 }, Giant: { pitch: -8, speed: 0.85, reverb: 25, room: 0.8 }
};
const LAB_KEY = "lsas_voice_presets";
const lab = Object.fromEntries(DIALS.map((d) => [d[0], d[5]]));
let preview = null;

const mixBack = (dry, wet, m) => dry.map((c, k) => c.map((v, i) => v * (1 - m) + wet[k][i] * m));
/** Runs the dial settings over audio. Echo and reverb may make it longer. */
function applyVoiceChain(chs, sr, p) {
  let d = chs;
  if (p.pitch) d = fxPitch(d, sr, p.pitch);
  if (p.speed !== 1) d = fxSpeed(d, sr, p.speed);
  if (p.low || p.mid || p.high) d = fxEq(d, sr, p.low, p.mid, p.high);
  if (p.robot) d = mixBack(d, fxRobot(d, sr), p.robot / 100);
  if (p.radio) d = mixBack(d, fxRadio(d, sr), p.radio / 100);
  if (p.tremolo) d = fxTremolo(d, sr, 6, p.tremolo / 100);
  if (p.echo) d = fxEcho(d, sr, p.echoTime, 0.45, p.echo / 100);
  if (p.reverb) d = fxReverb(d, sr, p.room, p.reverb / 100);
  if (d === chs) return chs.map((c) => c.slice());
  return fxLimit(d, sr, -0.5);
}

function drawDial(el) {
  const [key, label, min, max, , , unit] = DIALS.find((d) => d[0] === el.dataset.dial), v = lab[key];
  const k = (v - min) / (max - min), angle = -135 + 270 * k, arc = 2 * Math.PI * 24 * 0.75;
  el.querySelector(".dial-arc").style.strokeDasharray = `${arc * k} 200`;
  el.querySelector(".dial-pin").setAttribute("transform", `rotate(${angle} 32 32)`);
  const text = `${+v.toFixed(2)}${unit}`;
  el.querySelector("output").textContent = text;
  el.setAttribute("aria-valuenow", v); el.setAttribute("aria-valuetext", `${label} ${text}`);
}
function setDial(key, v) {
  const [, , min, max, step] = DIALS.find((d) => d[0] === key);
  lab[key] = +clamp(Math.round(v / step) * step, min, max).toFixed(2);
  drawDial(document.querySelector(`[data-dial="${key}"]`));
}
function loadPreset(values) { for (const [key, , , , , def] of DIALS) setDial(key, Number.isFinite(+values[key]) ? +values[key] : def); }
function userPresets() { try { return JSON.parse(localStorage.getItem(LAB_KEY)) || {}; } catch (_) { return {}; } }
function renderPresets(pick) {
  const mine = userPresets(), opt = (n, v) => `<option value="${escapeHtml(v)}">${escapeHtml(n)}</option>`;
  $("labPreset").innerHTML = `<optgroup label="Built in">${Object.keys(PRESETS).map((n) => opt(n, `b:${n}`)).join("")}</optgroup>` + (Object.keys(mine).length ? `<optgroup label="Yours">${Object.keys(mine).map((n) => opt(n, `u:${n}`)).join("")}</optgroup>` : "");
  if (pick) $("labPreset").value = pick;
}

/** The first selected clip's audio, without changing the project. */
function peekAudio() {
  const snap = snapshot(), list = targetClips();
  const audio = list.length ? clipAudio(list[0].clip) : null;
  Object.assign(S, JSON.parse(snap));
  return audio;
}
function stopPreview() { try { preview?.stop(); } catch (_) {} preview = null; }
function playBuffer(data) {
  stopPreview(); stop();
  const ac = ctx(); ac.resume();
  const buf = ac.createBuffer(data.length, data[0].length, S.sr);
  data.forEach((d, i) => buf.copyToChannel(d, i));
  preview = ac.createBufferSource(); preview.buffer = buf; preview.connect(ac.destination); preview.start();
}
function auditionLab(processed) {
  if (!hasTarget()) return;
  let data = peekAudio();
  if (!need(data, "No audio in that selection.")) return;
  data = data.map((d) => d.slice(0, S.sr * 15)); // long selections preview their first 15 seconds
  busy("Preparing preview…", async () => playBuffer(processed ? applyVoiceChain(data, S.sr, lab) : data));
}
function applyLab() {
  if (!hasTarget()) return;
  stopPreview();
  busy("Applying voice…", async () => {
    let done = 0;
    edit(() => {
      const list = targetClips();
      for (const { clip } of list) replaceAudio(clip, applyVoiceChain(clipAudio(clip), S.sr, lab), clip.name);
      done = list.length;
      if (done === 1) S.clipId = list[0].clip.id;
    });
    if (!done) return toast("No audio in that selection.", "error");
    closeLab();
    toast("Voice applied. Undo reverses it.", "success");
  });
}
function openLab() {
  $("lab").classList.add("open");
  $("labInfo").textContent = S.range ? `Selected range, ${(S.range.b - S.range.a).toFixed(2)} s` : findClip() ? `Clip “${findClip().clip.name}”` : "Select a clip or range first.";
}
function closeLab() { stopPreview(); $("lab").classList.remove("open"); }

function wireDial(el) {
  const key = el.dataset.dial, [, , min, max, step, def] = DIALS.find((d) => d[0] === key);
  let from = null;
  el.addEventListener("pointerdown", (e) => { el.setPointerCapture(e.pointerId); from = { id: e.pointerId, x: e.clientX, y: e.clientY, v: lab[key] }; e.preventDefault(); el.focus(); });
  el.addEventListener("pointermove", (e) => { if (from?.id === e.pointerId) setDial(key, from.v + ((from.y - e.clientY) + (e.clientX - from.x)) / 160 * (max - min)); });
  const end = () => { from = null; };
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  el.addEventListener("dblclick", () => setDial(key, def));
  el.addEventListener("keydown", (e) => {
    const d = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step }[e.key];
    if (d) { e.preventDefault(); e.stopPropagation(); setDial(key, lab[key] + d); }
    else if (e.key === "Home") { e.preventDefault(); e.stopPropagation(); setDial(key, def); }
  });
}

// ---- Text to speech: the main app's offline voice engine -----------------------
async function loadDictionary() {
  if (LEXICON.ready) return;
  if (typeof DecompressionStream === "undefined") return; // letter-to-sound rules still work
  const bytes = fromBase64($("cmuData").textContent.trim());
  LEXICON.load(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
}
async function speakText() {
  await loadDictionary();
  const text = $("ttsText").value.trim();
  if (!need(text, "Type something for the voice to say.")) return null;
  const r = synthesizeLine(text, $("ttsVoice").value, { rate: +$("ttsRate").value, pitch: +$("ttsPitch").value });
  if (!need(r.samples.length > 1, "Nothing to say.")) return null;
  return { data: [resampleLinear(r.samples, r.sampleRate / S.sr)], text };
}
function ttsPreview() { busy("Speaking…", async () => { const r = await speakText(); if (r) playBuffer(r.data); }); }
function ttsInsert() {
  busy("Creating speech…", async () => {
    const r = await speakText();
    if (!r) return;
    stopPreview();
    edit(() => {
      let track = curTrack();
      const clip = makeClip(addSource(r.data, `Speech: ${r.text.slice(0, 24)}`), S.playhead);
      if (track.clips.some((c) => c.start < clipEnd(clip) - 0.01 && clipEnd(c) > clip.start + 0.01)) { track = newTrack(`Voice ${S.tracks.length + 1}`); S.tracks.push(track); }
      track.clips.push(clip); S.trackId = track.id; S.clipId = clip.id; S.range = null;
      if ($("ttsCue").checked) { S.cues.push({ id: uid("q"), character: "Alex", text: r.text.replace(/<[^>]*>/g, "").trim(), start: clip.start, end: clipEnd(clip) }); S.cues.sort((a, b) => a.start - b.start); }
    });
    toast("Speech added to the timeline.", "success");
  });
}

function wireVoiceLab() {
  document.querySelectorAll("[data-dial]").forEach((el) => { wireDial(el); drawDial(el); });
  renderPresets("b:Clean");
  $("labPreset").addEventListener("change", (e) => { const [kind, name] = [e.target.value.slice(0, 1), e.target.value.slice(2)]; loadPreset((kind === "u" ? userPresets() : PRESETS)[name] || {}); });
  $("labSave").addEventListener("click", () => {
    const name = $("labName").value.trim() || `My voice ${Object.keys(userPresets()).length + 1}`;
    try { localStorage.setItem(LAB_KEY, JSON.stringify({ ...userPresets(), [name]: { ...lab } })); $("labName").value = ""; renderPresets(`u:${name}`); toast(`Saved “${name}”.`, "success"); } catch (_) { toast("This browser will not let the page keep presets.", "error"); }
  });
  $("labDelete").addEventListener("click", () => {
    const v = $("labPreset").value;
    if (!v.startsWith("u:")) return toast("Built-in presets stay. Pick one of yours to delete it.");
    const mine = userPresets(); delete mine[v.slice(2)];
    try { localStorage.setItem(LAB_KEY, JSON.stringify(mine)); } catch (_) {}
    renderPresets("b:Clean"); loadPreset({});
  });
  $("labOpen").addEventListener("click", openLab);
  $("labClose").addEventListener("click", closeLab);
  $("labOriginal").addEventListener("click", () => auditionLab(false));
  $("labPlay").addEventListener("click", () => auditionLab(true));
  $("labStop").addEventListener("click", stopPreview);
  $("labApply").addEventListener("click", applyLab);
  $("ttsVoice").innerHTML = Object.entries(TTS_VOICES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("");
  $("ttsPlay").addEventListener("click", ttsPreview);
  $("ttsAdd").addEventListener("click", ttsInsert);
}
