// Browser test of head-studio.html. Run from the project root:  node tests/head.test.cjs
const { chromium, devices } = require("playwright");
const { execFileSync } = require("child_process");
const fs = require("fs"), path = require("path"), os = require("os");
const ROOT = path.resolve(__dirname, ".."), TMP = fs.mkdtempSync(path.join(os.tmpdir(), "head-"));
const URL_ = "file://" + path.join(ROOT, "head-studio.html");
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  " + extra}`); if (!ok) failed++; };

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 800 } });
  const page = await context.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("dialog", (d) => d.accept());
  await page.goto(URL_);
  await page.waitForFunction(() => (document.getElementById("licenseFullText")?.textContent || "").length > 10000);
  const aboutAudit = await page.evaluate(() => {
    const text = document.getElementById("licenseFullText")?.textContent || "";
    const toggle = document.getElementById("adsToggle");
    return {
      hasAbout: !!document.querySelector("#tabs [data-panel=\"about\"]"),
      hasProfile: !!document.getElementById("authorAvatar") && (document.getElementById("authorBio")?.textContent || "").startsWith("“"),
      fullLicences: text.length > 10000 && text.includes("SIL OPEN FONT LICENSE") && text.includes("Carnegie Mellon University"),
      compulsoryAds: !!toggle?.checked && !!toggle.closest(".ads-switch")?.hidden && !!document.getElementById("adsUrlInput"),
      panelHidden: document.getElementById("adPanel")?.getAttribute("aria-hidden") === "true"
    };
  });
  check("About tab and fallback developer profile", aboutAudit.hasAbout && aboutAudit.hasProfile);
  check("complete embedded third-party licence text", aboutAudit.fullLicences);
  check("standalone ads default on with toggle hidden", aboutAudit.compulsoryAds && aboutAudit.panelHidden);


  // 3x3 sheets drawn in the browser: one transparent, one on solid white with white "eyes"
  const sheet = async (opaque) => {
    const url = await page.evaluate((opaque) => {
      const c = document.createElement("canvas"); c.width = c.height = 600;
      const g = c.getContext("2d");
      if (opaque) { g.fillStyle = "#ffffff"; g.fillRect(0, 0, 600, 600); }
      for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
        const x = col * 200 + 100 + (col - 1) * 10, y = row * 200 + 100 + (row - 1) * 10;
        g.fillStyle = "#c98f6a"; g.beginPath(); g.arc(x, y, 70, 0, 7); g.fill();
        g.fillStyle = "#ffffff"; g.fillRect(x - 35, y - 25, 20, 14); g.fillRect(x + 15, y - 25, 20, 14);
      }
      return c.toDataURL();
    }, opaque);
    const file = path.join(TMP, opaque ? "opaque.png" : "clear.png");
    fs.writeFileSync(file, Buffer.from(url.split(",")[1], "base64"));
    return file;
  };
  const clear = await sheet(false), opaque = await sheet(true);
  const tab = async (name) => page.click(`#tabs [data-panel="${name}"]`);
  const choose = async (trigger, files) => { const [fc] = await Promise.all([page.waitForEvent("filechooser"), trigger()]); await fc.setFiles(files); await page.waitForTimeout(400); };
  const grab = async (trigger) => { const [d] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), trigger()]); const p = path.join(TMP, Date.now() + "_" + d.suggestedFilename()); await d.saveAs(p); return p; };
  const set = (id, value) => page.evaluate(([id, value]) => { const el = document.getElementById(id); if (el.type === "checkbox") el.checked = value; else el.value = value; el.dispatchEvent(new Event(el.type === "range" || el.type === "number" ? "input" : "change", { bubbles: true })); }, [id, value]);
  /** RGBA samples of a PNG, decoded by the browser. */
  const pixels = async (file) => page.evaluate(async (b64) => {
    const bmp = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob(), { premultiplyAlpha: "none" });
    const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext("2d"); g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let white = 0, black = 0, grey = 0, colour = 0, solid = 0; const inside = [];
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] !== d[i + 1] || d[i] !== d[i + 2]) colour++;
      if (d[i] === 255) white++; else if (d[i] === 0) black++; else grey++;
      if (d[i + 3] === 255) solid++;
      inside.push(d[i + 3]);
    }
    const lum = []; for (let i = 0; i < d.length; i += 4) lum.push(d[i]);
    return { w: c.width, h: c.height, white, black, grey, colour, solid, n: d.length / 4, corner: [d[0], d[3]], alpha: inside, lum };
  }, fs.readFileSync(file).toString("base64"));

  await page.fill("#charName", "Ada"); await page.click("#addChar"); await page.click("#addHead");
  await choose(() => page.click("#loadSheet"), [clear]);
  await tab("export"); await set("expRes", "512x512");

  const colourPng = await pixels(await grab(() => page.click("#exportFrameBtn")));
  await set("expPass", "matte");
  const matte = await pixels(await grab(() => page.click("#exportFrameBtn")));
  check("matte is opaque white on black", matte.colour === 0 && matte.solid === matte.n && matte.corner[0] === 0 && matte.white > 10000, JSON.stringify([matte.colour, matte.solid, matte.white]));
  let differ = 0; for (let i = 0; i < matte.n; i++) if ((colourPng.alpha[i] > 127) !== (matte.lum[i] > 127)) differ++;
  check("matte lines up with the colour frame", differ === 0, differ);
  const count = async () => pixels(await grab(() => page.click("#exportFrameBtn")));
  await set("matChoke", 6); const shrunk = await count();
  await set("matChoke", -6); const grown = await count();
  await set("matChoke", 0);
  check("choke shrinks and grows the white area", shrunk.white < matte.white - 2000 && grown.white > matte.white + 2000, `${shrunk.white} ${matte.white} ${grown.white}`);
  await set("matFeather", 8); const soft = await count(); await set("matFeather", 0);
  check("feather softens the edge", soft.grey > matte.grey * 3, `${soft.grey} ${matte.grey}`);
  await set("matHard", true); const hard = await count(); await set("matHard", false);
  check("hard edge leaves only black and white", hard.grey === 0, hard.grey);
  await set("matInvert", true); const inv = await count(); await set("matInvert", false);
  check("invert swaps black and white", inv.corner[0] === 255 && Math.abs(inv.black - matte.white) < 2);

  await set("expPass", "both"); await set("expStart", 0); await set("expEnd", 2);
  const zip = await grab(() => page.click("#exportBtn"));
  const names = execFileSync("python3", ["-I", "-c", "import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nprint(','.join(z.namelist()))", zip]).toString().trim();
  check("sequence ZIP has matching colour and matte folders", names === "colour/head_0000.png,matte/head_matte_0000.png,colour/head_0001.png,matte/head_matte_0001.png,colour/head_0002.png,matte/head_matte_0002.png", names);

  await set("expPass", "matte"); await set("expEnd", 23);
  const webm = await grab(() => page.click("#exportWebmBtn"));
  const video = await page.evaluate(async (b64) => {
    const v = document.createElement("video");
    v.src = URL.createObjectURL(await (await fetch("data:video/webm;base64," + b64)).blob());
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error("video unreadable")); });
    v.currentTime = 1e6; await new Promise((res) => { v.onseeked = res; });
    return { w: v.videoWidth, h: v.videoHeight, t: v.currentTime };
  }, fs.readFileSync(webm).toString("base64"));
  check("WebM matte plays at the right size and length", video.w === 512 && video.h === 512 && video.t > 0.7 && video.t < 1.6, JSON.stringify(video));

  await set("matPreview", true); await page.waitForTimeout(3600); // let the notices clear
  await page.screenshot({ path: path.join(ROOT, "tests/head-matte.png") });
  await set("matPreview", false);

  // opaque sheet
  await tab("chars"); await choose(() => page.click("#loadSheet"), [opaque]);
  await tab("export"); await set("expPass", "matte");
  const box = await count();
  check("opaque sheet is warned about", (await page.locator(".toast.error").allTextContents()).some((t) => t.includes("solid background")));
  await tab("chars"); await page.click("#keyPick"); await tab("export");
  const keyed = await count();
  check("background removal gives a head-shaped matte", keyed.white < box.white * 0.75 && keyed.white > 10000, `${keyed.white} ${box.white}`);
  check("white details inside the head are kept", Math.abs(keyed.white - matte.white) < matte.white * 0.06, `${keyed.white} ${matte.white}`);

  // lips and a long timeline
  await tab("lips");
  const dat = path.join(TMP, "a.dat"); fs.writeFileSync(dat, "MohoSwitch1\n1 rest\n12 AI\n20000 O\n");
  await choose(() => page.click("#loadLips"), [dat]);
  await page.click("#btnNextKey");
  const tlWidth = await page.evaluate(() => [document.getElementById("tl").width, document.getElementById("tlSpace").offsetWidth]);
  check("a very long timeline keeps a small canvas", tlWidth[0] < 4000 && tlWidth[1] > 100000, tlWidth.join());

  // project, autosave, hostile file
  await tab("export"); await set("matChoke", 3);
  const project = JSON.parse(fs.readFileSync(await grab(() => page.click("#btnSave"))));
  check("matte settings and key are saved in the project", project.matte.choke === 3 && project.chars[0].heads[0].key.on === true);
  await page.waitForTimeout(1800); await page.reload(); await page.waitForTimeout(900);
  check("autosave restores the session", (await page.locator("#charList button").count()) === 1 && (await page.inputValue("#matChoke")) === "3");
  const evil = path.join(TMP, "evil.headstudio.json");
  fs.writeFileSync(evil, JSON.stringify({ format: "head-studio", name: "evil", chars: [{ id: "a", name: "<img src=x onerror=\"document.title='pwned'\">", heads: [{ id: "b", type: "grid9", name: "h", front: { src: "https://example.com/track.png" } }], keys: "nope" }] }));
  const remote = []; page.on("request", (r) => r.url().startsWith("http") && remote.push(r.url()));
  await choose(() => page.click("#btnOpen"), [evil]);
  check("hostile project: no markup run, no remote picture loaded", (await page.title()) === "Head Studio" && !remote.length && (await page.inputValue("#projName")) === "evil", remote.join());
  await page.click("#btnNew"); await page.waitForTimeout(200);
  check("New clears the project", (await page.locator("#charList button").count()) === 0);
  check("no page errors on desktop", !errors.length, errors.join(" | "));

  // phone
  const phone = await browser.newContext({ ...devices["Pixel 5"] });
  const m = await phone.newPage(), mErrors = [];
  m.on("pageerror", (e) => mErrors.push(e.message));
  await m.goto(URL_);
  await m.screenshot({ path: path.join(ROOT, "tests/head-phone.png") });
  await m.tap("#btnPanel");
  await m.screenshot({ path: path.join(ROOT, "tests/head-phone-panel.png") });
  await m.tap("#panelClose");
  check("phone panel opens and closes", !(await m.isVisible(".panel")));
  check("no sideways scroll on a phone", (await m.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
  check("no page errors on phone", !mErrors.length, mErrors.join(" | "));

  await browser.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(failed ? `\n${failed} FAILED` : "\nALL PASSED");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
