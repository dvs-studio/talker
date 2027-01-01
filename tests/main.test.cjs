// Browser test for index.html. Run from the project root: node tests/main.test.cjs
const path = require('path');
const { chromium } = require('playwright');
const url = 'file://' + path.resolve(__dirname, '..', 'index.html');
const fails = [];
const check = (name, ok, extra = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + extra)); if (!ok) fails.push(name); };
const near = (a, b, eps = 0.06) => Math.abs(a - b) <= eps;

async function open(browser, opts) {
  const page = await browser.newPage(opts);
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e)));
  await page.goto(url);
  await page.waitForSelector('#splash', { state: 'detached', timeout: 60000 });
  return page;
}
// The app is one module script, so state is read through the autosave and the script editor.
const lines = (page) => page.evaluate(() => [...document.querySelectorAll('#scriptList .card')].map((c) => ({
  start: +c.querySelectorAll('input')[0].value, end: +c.querySelectorAll('input')[1].value,
  text: c.querySelector('textarea').value })));
const controlScript = (page) => page.evaluate(() => document.getElementById('controlScriptInput').value);

/** Screen position of a time on a timeline lane ('phrase' | 'word'). */
async function at(page, t, lane) {
  return page.evaluate(({ t, lane }) => {
    const cv = document.getElementById('timelineCanvas'), r = cv.getBoundingClientRect();
    const zoom = +document.getElementById('hZoomSlider').value;
    const waveH = Math.max(100, Math.round(Math.max(120, r.height - 48)));
    const h = Math.round(waveH * 0.24);
    const y = r.top + 48 + (lane === 'phrase' ? h / 2 : h * 1.5);
    return { x: r.left + 68 + t * zoom, y, zoom };
  }, { t, lane });
}
async function drag(page, from, dx) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(from.x + (dx * i) / 8, from.y);
  await page.mouse.up();
  await page.waitForTimeout(150);
}
async function setLines(page, script) {
  await page.evaluate((s) => {
    document.querySelectorAll('details.group').forEach((d) => { d.open = true; });
    const ta = document.getElementById('controlScriptInput');
    ta.value = s;
    document.getElementById('btnParseControlScript').click();
    // whole-number zoom so screen positions can be computed from the slider
    const z = document.getElementById('hZoomSlider');
    z.value = 90; z.dispatchEvent(new Event('input'));
    document.getElementById('timelineCanvas').dispatchEvent(new WheelEvent('wheel', { deltaY: -1e6, cancelable: true }));
  }, script);
  await page.waitForTimeout(200);
}

(async () => {
  const browser = await chromium.launch();
  const page = await open(browser, { viewport: { width: 1440, height: 900 } });
  await page.waitForFunction(() => (document.getElementById("licenseFullText")?.textContent || "").length > 10000);
  const aboutAudit = await page.evaluate(() => {
    const text = document.getElementById("licenseFullText")?.textContent || "";
    const toggle = document.getElementById("adsToggle");
    return {
      hasAbout: !!document.querySelector("#tab-about"),
      hasProfile: !!document.getElementById("authorAvatar") && (document.getElementById("authorBio")?.textContent || "").startsWith("“"),
      fullLicences: text.length > 10000 && text.includes("SIL OPEN FONT LICENSE") && text.includes("Carnegie Mellon University"),
      compulsoryAds: !!toggle?.checked && !!toggle.closest(".ads-switch")?.hidden && !!document.getElementById("adsUrlInput"),
      panelHidden: document.getElementById("adPanel")?.getAttribute("aria-hidden") === "true"
    };
  });
  check("About tab and fallback developer profile", aboutAudit.hasAbout && aboutAudit.hasProfile);
  check("complete embedded third-party licence text", aboutAudit.fullLicences);
  check("standalone ads default on with toggle hidden", aboutAudit.compulsoryAds && aboutAudit.panelHidden);

  await page.evaluate(() => localStorage.clear());

  await setLines(page, '{Alex} [s=0.50-E=2.50] Hello there friend\n{Alex} [s=4.00-E=6.00] Second line here');
  let l = await lines(page);
  check('two lines set', l.length === 2 && near(l[0].start, 0.5) && near(l[1].end, 6), JSON.stringify(l));

  await page.click('#toolEdit');
  // move the first phrase right by 0.8 s
  let p = await at(page, 1.5, 'phrase');
  await drag(page, p, 0.8 * p.zoom);
  l = await lines(page);
  check('phrase moved', near(l[0].start, 1.3, 0.1) && near(l[0].end - l[0].start, 2, 0.05), JSON.stringify(l));
  await page.click('#btnUndo');
  l = await lines(page);
  check('undo restores phrase', near(l[0].start, 0.5) && near(l[0].end, 2.5), JSON.stringify(l));

  // scale by the right edge
  p = await at(page, 2.5, 'phrase'); p.x -= 4;
  await drag(page, p, 0.6 * p.zoom);
  l = await lines(page);
  check('phrase scaled', near(l[0].start, 0.5) && near(l[0].end, 3.1, 0.12), JSON.stringify(l));
  await page.click('#btnUndo');

  // drag the first line past the second: order swaps and nothing overlaps
  p = await at(page, 1.5, 'phrase');
  await drag(page, p, 4.2 * p.zoom);
  l = await lines(page);
  check('phrases reordered', l.length === 2 && l[0].text.startsWith('Second') && l[1].text.startsWith('Hello'), JSON.stringify(l));
  check('no overlap after reorder', l[1].start >= l[0].end - 0.011, JSON.stringify(l));
  await page.click('#btnUndo');

  // swap words: drag "Hello" past "there"
  p = await at(page, 0.75, 'word');
  await drag(page, p, 0.75 * p.zoom);
  l = await lines(page);
  check('words reordered', /^there Hello|^there friend Hello/i.test(l[0].text), l[0].text);
  await page.click('#btnUndo');
  check('undo restores words', (await lines(page))[0].text === 'Hello there friend');

  // a manual move survives a rebuild of all shapes
  p = await at(page, 5.0, 'phrase');
  await drag(page, p, 0.5 * p.zoom);
  const moved = await lines(page);
  await page.evaluate(() => document.getElementById('btnAlignScript').click());
  const after = await lines(page);
  check('move survives realign', near(after[1].start, moved[1].start, 0.02) && near(after[1].end, moved[1].end, 0.02), JSON.stringify([moved[1], after[1]]));

  // multi-phrase line splits when one phrase is dragged
  await setLines(page, '{Alex} [s=0.50-E=3.50] One two, three four.\n{Alex} [s=6.00-E=7.00] End');
  p = await at(page, 1.0, 'phrase');
  await drag(page, p, 0.3 * p.zoom);
  l = await lines(page);
  check('line split on phrase drag', l.length === 3 && l[0].text === 'One two,' && l[1].text === 'three four.', JSON.stringify(l));
  await page.click('#btnUndo');
  check('undo joins the line', (await lines(page)).length === 2);

  // select tool must not move anything
  await page.click('#toolSelect');
  const before = await controlScript(page);
  p = await at(page, 1.0, 'phrase');
  await drag(page, p, 100);
  check('select tool does not move', (await controlScript(page)) === before);

  // hostile project file: colours are not allowed to inject markup
  const pgo = 'lipsync version 1\na.wav\n24\n48\n1\n\tX\n\t\n\t0\n\n// @NON_SPEECH_FOOTER\n' + JSON.stringify({ schema: 'lip-sync-studio-hybrid-pgo', fps: 24, duration: 2, characters: [{ id: 'c1', name: 'X', skin: '#fff', hair: '#000', shirt: '"><img src=x onerror="window.__pwn=1">', visemes: [] }], sentences: [] });
  await page.setInputFiles('#pgoFileInput', { name: 'bad.pgo', mimeType: 'text/plain', buffer: Buffer.from(pgo) });
  await page.waitForTimeout(400);
  check('no injection from project colours', !(await page.evaluate(() => window.__pwn)));
  check('no page errors (desktop)', !page.errors.length, page.errors.join(' | '));
  await page.screenshot({ path: path.resolve(__dirname, 'main-desktop.png') });

  // phone: touch drag of a phrase
  const phone = await open(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await phone.evaluate(() => localStorage.clear());
  await setLines(phone, '{Alex} [s=0.30-E=1.80] Hello there');
  await phone.evaluate(() => document.getElementById('toolEdit').click());
  const q = await at(phone, 1.0, 'phrase');
  const cdp = await phone.context().newCDPSession(phone);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', q.x, q.y);
  for (let i = 1; i <= 6; i++) await touch('touchMove', q.x + i * 8, q.y);
  await touch('touchEnd');
  await phone.waitForTimeout(200);
  const pl = await lines(phone);
  check('touch drag moves phrase', pl[0].start > 0.6, JSON.stringify(pl));
  // Open and collapse panel, then verify top bar has no horizontal overflow and stageCanvas stays centered
  await phone.evaluate(() => document.getElementById('tab-script').click());
  await phone.waitForTimeout(100);
  await phone.evaluate(() => document.getElementById('btnClosePanel').click());
  await phone.waitForTimeout(150);
  const phoneLayout = await phone.evaluate(() => {
    const tb = document.querySelector('.topbar');
    const tbRect = tb.getBoundingClientRect();
    const saveRect = document.getElementById('btnTopSavePgo').getBoundingClientRect();
    const svRect = document.querySelector('.stage-view').getBoundingClientRect();
    const cvRect = document.getElementById('stageCanvas').getBoundingClientRect();
    return {
      tbOverflow: tb.scrollWidth - tb.clientWidth,
      pageOverflow: document.documentElement.scrollWidth - innerWidth,
      saveInside: saveRect.right <= tbRect.right + 1 && saveRect.left >= tbRect.left - 1,
      dxCenter: Math.abs((cvRect.left + cvRect.width / 2) - (svRect.left + svRect.width / 2)),
      dyCenter: Math.abs((cvRect.top + cvRect.height / 2) - (svRect.top + svRect.height / 2)),
      cvHeight: cvRect.height,
      svHeight: svRect.height,
    };
  });
  check('phone top bar has no horizontal overflow', phoneLayout.tbOverflow <= 1 && phoneLayout.pageOverflow <= 1 && phoneLayout.saveInside, JSON.stringify(phoneLayout));
  check('phone stage canvas centered after panel collapse', phoneLayout.dxCenter <= 2 && phoneLayout.dyCenter <= 2 && phoneLayout.cvHeight >= phoneLayout.svHeight - 4, JSON.stringify(phoneLayout));
  check('no page errors (phone)', !phone.errors.length, phone.errors.join(' | '));
  await phone.screenshot({ path: path.resolve(__dirname, 'main-phone.png') });

  await browser.close();
  if (fails.length) { console.error('FAILED:', fails.join(', ')); process.exit(1); }
  console.log('all main tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
