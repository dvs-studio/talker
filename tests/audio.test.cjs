// Black-box browser test of audio-studio.html. Run from the project root:
//   node tests/audio.test.cjs
const { chromium, devices } = require("playwright");
const { execFileSync } = require("child_process");
const fs = require("fs"), path = require("path"), os = require("os");
const ROOT = path.resolve(__dirname, ".."), TMP = fs.mkdtempSync(path.join(os.tmpdir(), "audio-"));
const URL_ = "file://" + path.join(ROOT, "audio-studio.html");
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  " + extra}`); if (!ok) failed++; };

function wav(file, seconds, channels, fn) {
  const sr = 44100, n = Math.round(seconds * sr), b = Buffer.alloc(44 + n * channels * 2);
  b.write("RIFF", 0); b.writeUInt32LE(b.length - 8, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(channels, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * channels * 2, 28); b.writeUInt16LE(channels * 2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * channels * 2, 40);
  for (let i = 0; i < n; i++) for (let c = 0; c < channels; c++) b.writeInt16LE(Math.round(fn(i / sr, c) * 32000), 44 + (i * channels + c) * 2);
  const p = path.join(TMP, file); fs.writeFileSync(p, b); return p;
}
const readWav = (b) => { const ch = b.readUInt16LE(22), n = (b.length - 44) / 2 / ch; return { ch, n, data: Array.from({ length: ch }, (_, c) => Float32Array.from({ length: n }, (_, i) => b.readInt16LE(44 + (i * ch + c) * 2) / 32767)) }; };
const rms = (d, a, b) => { let s = 0, n = 0; for (let i = Math.round(a * 44100); i < Math.round(b * 44100) && i < d.length; i++, n++) s += d[i] * d[i]; return Math.sqrt(s / (n || 1)); };
function unzip(file) {
  const out = fs.mkdtempSync(path.join(TMP, "z-"));
  execFileSync("python3", ["-I", "-c", "import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nz.extractall(sys.argv[2])", file, out]);
  return fs.readdirSync(out).sort().map((n) => ({ name: n, bytes: fs.readFileSync(path.join(out, n)) }));
}

(async () => {
  const voice = wav("voice.wav", 6, 1, (t) => (t > 1 && t < 2.5) || (t > 4 && t < 5) ? 0.5 * Math.sin(2 * Math.PI * 220 * t) : 0.001 * Math.sin(t * 9000));
  const music = wav("music.wav", 6, 2, (t, c) => 0.25 * Math.sin(2 * Math.PI * 440 * t) + 0.15 * Math.sin(2 * Math.PI * (c ? 700 : 900) * t));
  const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 800 } });
  const page = await context.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(URL_);
  await page.waitForFunction(() => (document.getElementById("licenseFullText")?.textContent || "").length > 10000);
  const aboutAudit = await page.evaluate(() => {
    const text = document.getElementById("licenseFullText")?.textContent || "";
    const toggle = document.getElementById("adsToggle");
    return {
      hasAbout: !!document.querySelector("[data-tab=\"about\"]"),
      hasProfile: !!document.getElementById("authorAvatar") && (document.getElementById("authorBio")?.textContent || "").startsWith("“"),
      fullLicences: text.length > 10000 && text.includes("SIL OPEN FONT LICENSE") && text.includes("Carnegie Mellon University") && text.includes("LGPL"),
      compulsoryAds: !!toggle?.checked && !!toggle.closest(".ads-switch")?.hidden && !!document.getElementById("adsUrlInput"),
      panelHidden: document.getElementById("adPanel")?.getAttribute("aria-hidden") === "true"
    };
  });
  check("About tab and fallback developer profile", aboutAudit.hasAbout && aboutAudit.hasProfile);
  check("complete embedded third-party licence text", aboutAudit.fullLicences);
  check("standalone ads default on with toggle hidden", aboutAudit.compulsoryAds && aboutAudit.panelHidden);

  const idle = async () => { await page.waitForTimeout(150); await page.waitForFunction(() => !document.getElementById("busy").classList.contains("open"), null, { timeout: 60000 }); };
  const choose = async (trigger, files) => { const [fc] = await Promise.all([page.waitForEvent("filechooser"), trigger()]); await fc.setFiles(files); await idle(); };
  const grab = async (trigger) => { const [d] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), trigger()]); const p = path.join(TMP, Date.now() + "_" + d.suggestedFilename()); await d.saveAs(p); await idle(); return p; };
  const tab = async (name) => { if (!(await page.isVisible(`[data-pane="${name}"]`))) await page.click(`[data-tab="${name}"]`); };
  const project = async () => { const b = fs.readFileSync(await grab(() => page.click("#btnSave"))); return { head: JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4)).toString()), bytes: b }; };
  const tracks = async () => { await tab("file"); return unzip(await grab(() => page.click("#btnZip"))).map((f) => ({ name: f.name, ...readWav(f.bytes) })); };
  const selectTrack = (i) => page.locator(".head .head-name").nth(i).click();

  await choose(() => page.click("#btnImport"), [voice]);
  await page.evaluate(() => { document.getElementById("btnStop").click(); });
  await choose(() => page.click("#btnImport"), [music]);
  check("two files land on two tracks", (await page.locator(".head[data-track]").count()) === 2);
  // the second import lands at the playhead, which is still at 0
  let p = await project();
  check("both clips start at zero", p.head.tracks.every((t) => t.clips[0].start === 0), JSON.stringify(p.head.tracks.map((t) => t.clips[0].start)));

  let z = await tracks();
  check("track ZIP is valid and padded to equal length", z.length === 2 && z[0].n === z[1].n, z.map((f) => f.n).join());
  check("mono track stays mono at full level", z[0].ch === 1 && Math.abs(rms(z[0].data[0], 1.2, 2.3) - 0.5 * 32000 / 32767 / Math.SQRT2) < 0.02, `${z[0].ch} ${rms(z[0].data[0], 1.2, 2.3)}`);
  const before = z[1];

  await selectTrack(1); await tab("tools");
  await page.click("#btnDuck"); await idle();
  z = await tracks();
  const under = rms(z[1].data[0], 1.5, 2.2) / rms(before.data[0], 1.5, 2.2), gap = rms(z[1].data[0], 3.4, 3.8) / rms(before.data[0], 3.4, 3.8);
  check("ducking turns music down under speech only", under < 0.35 && gap > 0.9, `under ${under.toFixed(2)} gap ${gap.toFixed(2)}`);
  await page.click("#btnUndo"); z = await tracks();
  check("undo restores ducked audio", Math.abs(rms(z[1].data[0], 1.5, 2.2) - rms(before.data[0], 1.5, 2.2)) < 0.001);

  await selectTrack(1); await page.locator("#timeline").click({ position: { x: 100, y: 64 + 92 + 46 } });
  await tab("tools"); await page.click("#btnMidSide"); await idle();
  p = await project();
  check("centre/side split makes two tracks", p.head.tracks.some((t) => t.name === "Centre") && p.head.tracks.some((t) => t.name === "Sides"), p.head.tracks.map((t) => t.name).join());
  const cs = p.head.tracks.findIndex((t) => t.name === "Centre");
  await selectTrack(cs); await tab("tools"); await page.click("#btnMergeDown"); await idle();
  z = await tracks();
  let worst = 0; for (let i = 44100; i < 88200; i++) worst = Math.max(worst, Math.abs(z[1].data[0][i] - before.data[0][i]), Math.abs(z[1].data[1][i] - before.data[1][i]));
  check("centre + sides merged equals the original", z.length === 2 && worst < 0.002, `${z.length} ${worst}`);

  await tab("tools"); await page.click("#btnMergeAll"); await idle();
  check("merge all gives one track", (await page.locator(".head[data-track]").count()) === 1);
  await page.click("#btnUndo");
  check("undo brings the tracks back", (await page.locator(".head[data-track]").count()) === 2, `${await page.locator(".head[data-track]").count()} heads; ${await page.locator(".head .head-name").allTextContents()}`);

  // loops
  await selectTrack(0); await page.locator("#timeline").click({ position: { x: 100, y: 110 } });
  await tab("clip"); await page.fill("#loopName", "Intro <b>"); await page.click("#btnLoopSave");
  p = await project();
  check("loop saved into the project", p.head.loops.length === 1 && p.head.loops[0].name === "Intro <b>");
  check("loop name is shown as text", (await page.locator("#loopList b").count()) === 0 && (await page.locator(".loop-play").count()) === 1);
  await page.click(".loop-play"); await page.waitForTimeout(300);
  check("saved loop plays", (await page.getAttribute("#btnLoop", "aria-pressed")) === "true");
  await page.click("#btnStop"); await page.click("#btnLoop"); await page.keyboard.press("Escape");

  // voice lab
  await selectTrack(0); await page.locator("#timeline").click({ position: { x: 100, y: 110 } });
  await tab("voice"); await page.click("#labOpen");
  await page.focus('[data-dial="pitch"]'); for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowUp");
  check("dial responds to keys", (await page.getAttribute('[data-dial="pitch"]', "aria-valuenow")) === "3");
  const box = await page.locator('[data-dial="echo"]').boundingBox();
  await page.mouse.move(box.x + 30, box.y + 30); await page.mouse.down(); await page.mouse.move(box.x + 30, box.y - 50, { steps: 5 }); await page.mouse.up();
  check("dial responds to dragging", +(await page.getAttribute('[data-dial="echo"]', "aria-valuenow")) > 30);
  const srcBefore = (await page.evaluate(() => 0), p.head.tracks[0].clips[0].src);
  await page.click("#labPlay"); await idle(); await page.click("#labStop");
  await page.fill("#labName", "Mine"); await page.click("#labSave");
  await page.screenshot({ path: path.join(ROOT, "tests/audio-lab.png") });
  await page.click("#labApply"); await idle();
  p = await project();
  const c0 = p.head.tracks[0].clips[0];
  check("apply replaces the clip audio and adds the echo tail", c0.src !== srcBefore && c0.len > 6.1, `${c0.len}`);
  await page.click("#btnUndo");
  await tab("voice"); await page.click("#labOpen");
  await page.selectOption("#labPreset", "b:Clean"); await page.selectOption("#labPreset", "u:Mine");
  check("saved preset reloads", (await page.getAttribute('[data-dial="pitch"]', "aria-valuenow")) === "3");
  await page.click("#labClose");

  // text to speech
  await tab("voice"); await page.fill("#ttsText", "Hello there, this is a test."); await page.click("#ttsAdd"); await idle();
  p = await project();
  const speech = p.head.tracks.flatMap((t) => t.clips).find((c) => c.name.startsWith("Speech:"));
  check("speech added with a subtitle line", speech && speech.len > 0.8 && speech.len < 6 && p.head.cues.length === 1, speech && speech.len);
  await page.click("#btnUndo");

  // noise profile
  await selectTrack(0); await page.locator("#timeline").click({ position: { x: 100, y: 110 } });
  await tab("clean"); await page.click('[data-act="learnNoise"]'); await page.fill("#noiseName", "Room"); await page.click("#btnNoiseSave");
  await page.click("#btnNoiseUse");
  check("noise profile saved and listed", (await page.locator("#noiseSel option").allTextContents()).includes("Room"));

  // spectrogram
  await page.click("#btnSpectro"); await page.waitForTimeout(500);
  check("spectrogram toggles on", (await page.getAttribute("#btnSpectro", "aria-pressed")) === "true");
  await page.screenshot({ path: path.join(ROOT, "tests/audio-spectrogram.png") });
  await page.click("#btnSpectro");

  // batch
  await tab("tools"); await page.check("#batNr"); await page.check("#batHp");
  let batch;
  const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("#btnBatch")]);
  batch = unzip(await grab(() => fc.setFiles([voice, music])));
  check("batch ZIP holds one processed file per input", batch.length === 2 && batch.every((f) => readWav(f.bytes).n > 44100), batch.map((f) => f.name).join());
  const trimmed = readWav(batch.find((f) => f.name.startsWith("voice")).bytes);
  check("batch trimmed the quiet ends", trimmed.n / 44100 < 5.5, trimmed.n / 44100);

  // other export
  await tab("file"); await page.selectOption("#expFormat", "mp3");
  const mp3 = fs.readFileSync(await grab(() => page.click("#btnExport")));
  check("MP3 export writes a file", mp3.length > 20000);

  // persistent undo across reload
  await selectTrack(0); await page.locator("#timeline").click({ position: { x: 100, y: 110 } });
  await tab("clip"); await page.fill("#clipGain", "-6"); await page.press("#clipGain", "Tab");
  await page.waitForTimeout(2600);
  await page.reload(); await page.waitForTimeout(1500);
  check("undo history survives a reload", !(await page.isDisabled("#btnUndo")));
  await page.click("#btnUndo"); p = await project();
  check("undo after reload restores the earlier volume", p.head.tracks[0].clips[0].gain === 0, p.head.tracks[0].clips[0].gain);
  check("saved project files carry no undo history", p.head.history.length === 0);

  // hostile and old-style project files
  const make = (head, extra) => { const h = Buffer.from(JSON.stringify(head)), len = Buffer.alloc(4); len.writeUInt32LE(h.length); const f = path.join(TMP, `p${Math.random()}.lsaudio`); fs.writeFileSync(f, Buffer.concat([Buffer.from("LSAS"), len, h, extra])); return f; };
  const evil = '"><img src=x onerror="document.title=\'pwned\'">';
  await choose(() => tab("file").then(() => page.click("#btnOpen")), [make({ format: "lipsync-audio-studio", version: 1, sr: 44100, name: "old", tracks: [{ id: evil, name: "T", gain: 0, pan: 0, mute: false, solo: false, clips: [] }], cues: [{ id: evil, character: evil, text: evil, start: 0, end: 1 }], sources: [] }, Buffer.alloc(0))]);
  check("old project without loops opens", (await page.locator(".head[data-track]").count()) === 1 && (await page.inputValue("#projName")) === "old");
  check("markup inside a project file is not run", (await page.title()) === "Audio Studio" && (await page.locator(".head img, #cueList img").count()) === 0);
  check("no page errors on desktop", !errors.length, errors.join(" | "));

  // phone
  const phone = await browser.newContext({ ...devices["Pixel 5"], acceptDownloads: true });
  const m = await phone.newPage(), mErrors = [];
  m.on("pageerror", (e) => mErrors.push(e.message));
  await m.goto(URL_);
  const [fc2] = await Promise.all([m.waitForEvent("filechooser"), m.tap("#btnImport")]);
  await fc2.setFiles([voice]); await m.waitForTimeout(1000);
  await m.tap('[data-tab="tools"]');
  await m.screenshot({ path: path.join(ROOT, "tests/audio-phone-tools.png") });
  await m.tap('[data-tab="voice"]'); await m.tap("#labOpen");
  await m.screenshot({ path: path.join(ROOT, "tests/audio-phone-lab.png") });
  const overflow = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check("no sideways scroll on a phone", overflow <= 0, overflow);
  check("no page errors on phone", !mErrors.length, mErrors.join(" | "));

  await browser.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(failed ? `\n${failed} FAILED` : "\nALL PASSED");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
