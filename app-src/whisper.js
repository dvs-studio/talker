  // @BM-20: SPEECH TO TEXT (Whisper), shared by both apps. Desktop only: hidden on phones and tablets.
  const STT_CDN = "https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/";
  const STT_ENGINE_FILES = ["transformers.min.js", "ort-wasm-simd.wasm", "ort-wasm.wasm"];
  const STT_MODELS = [
    ["Xenova/whisper-tiny.en", "English, small (about 40 MB)"],
    ["Xenova/whisper-base.en", "English, better (about 80 MB)"],
    ["Xenova/whisper-tiny", "Other languages, small (about 40 MB)"]
  ];
  const STT_LANGS = ["english", "french", "spanish", "portuguese", "german", "italian", "dutch", "arabic", "hausa", "yoruba", "swahili", "hindi", "chinese", "japanese", "korean", "russian"];
  const stt = { mode: "folder", model: STT_MODELS[0][0], lang: "english", dir: null, files: null, folderName: "", engine: null, engineKey: "" };
  try { Object.assign(stt, JSON.parse(localStorage.getItem("lipsync_stt") || "{}")); } catch (_) {}
  const sttRemember = () => { try { localStorage.setItem("lipsync_stt", JSON.stringify({ mode: stt.mode, model: stt.model, lang: stt.lang })); } catch (_) {} };

  function sttSupported() {
    const ua = navigator.userAgent;
    if (navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return false;
    if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return false; // iPad asking for the desktop site
    // A touch-only device (for example Android with "desktop site" switched on)
    return !(matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches);
  }

  const sttDb = (mode, fn) => new Promise((resolve, reject) => {
    const open = indexedDB.open("lipsync_speech", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("kv");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => { const tx = open.result.transaction("kv", mode), req = fn(tx.objectStore("kv")); tx.oncomplete = () => { resolve(req.result); open.result.close(); }; tx.onerror = () => reject(tx.error); };
  });

  /** Reads one file from the chosen folder, or null. */
  async function sttFolderRead(path) {
    if (stt.dir) {
      try {
        let dir = stt.dir;
        const parts = path.split("/");
        for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p);
        return await (await dir.getFileHandle(parts.at(-1))).getFile();
      } catch (_) { return null; }
    }
    return stt.files?.get(path) || null;
  }
  /** Saves into the folder when it is writable. A failed or partial write is removed. */
  async function sttFolderWrite(path, blob) {
    if (!stt.dir) return;
    const parts = path.split("/");
    let dir = stt.dir;
    for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
    const out = await (await dir.getFileHandle(parts.at(-1), { create: true })).createWritable();
    try { await out.write(blob); await out.close(); }
    catch (e) { await out.abort().catch(() => {}); await dir.removeEntry(parts.at(-1)).catch(() => {}); throw e; }
  }

  // Looks like the browser Cache API to the library, but lives in the user's folder.
  const sttModelParts = (key) => /\/([^/]+\/[^/]+)\/resolve\/[^/]+\/(.+)$/.exec(String(key));
  const sttFolderCache = {
    async match(key) {
      const m = sttModelParts(key);
      if (!m) return undefined;
      const [, model, file] = m, short = model.split("/")[1];
      for (const path of [`models/${model}/${file}`, `${model}/${file}`, `${short}/${file}`, ...(stt.folderName === short ? [file] : [])]) {
        const f = await sttFolderRead(path);
        if (f && f.size) return new Response(f, { headers: { "content-length": String(f.size) } });
      }
      return undefined;
    },
    async put(key, response) {
      const m = sttModelParts(key);
      if (m) await sttFolderWrite(`models/${m[1]}/${m[2]}`, await response.blob());
    }
  };

  // The same interface backed by IndexedDB ("install into this browser"). It also works for pages opened from a file,
  // where the browser's own Cache API does not.
  const sttBrowserCache = {
    async match(key) {
      const m = sttModelParts(key);
      const blob = m && (await sttDb("readonly", (s) => s.get(`model:${m[1]}/${m[2]}`)).catch(() => null));
      return blob ? new Response(blob, { headers: { "content-length": String(blob.size) } }) : undefined;
    },
    async put(key, response) {
      const m = sttModelParts(key);
      if (!m) return;
      const blob = await response.blob();
      await sttDb("readwrite", (s) => s.put(blob, `model:${m[1]}/${m[2]}`));
    }
  };
  async function sttClearBrowser() {
    const keys = await sttDb("readonly", (s) => s.getAllKeys());
    for (const k of keys) if (k !== "dir") await sttDb("readwrite", (s) => s.delete(k));
  }

  async function sttEngineFile(name, report) {
    if (stt.mode === "folder") {
      const f = (await sttFolderRead(`engine/${name}`)) || (await sttFolderRead(name));
      if (f && f.size) return f;
    }
    else {
      const saved = await sttDb("readonly", (s) => s.get(`engine:${name}`)).catch(() => null);
      if (saved) return saved;
    }
    report(`Downloading the speech engine (${name})…`);
    const response = await fetch(STT_CDN + name).catch(() => null);
    if (!response?.ok) throw new Error("Could not download the speech engine. Check the internet connection.");
    const blob = await response.blob();
    if (stt.mode === "folder") await sttFolderWrite(`engine/${name}`, blob).catch(() => {});
    else await sttDb("readwrite", (s) => s.put(blob, `engine:${name}`)).catch(() => {});
    return blob;
  }

  async function sttLoadEngine(report) {
    const key = `${stt.mode}:${stt.folderName}`;
    if (stt.engine && stt.engineKey === key) return stt.engine;
    const urls = {};
    for (const name of STT_ENGINE_FILES) {
      const blob = await sttEngineFile(name, report);
      urls[name] = URL.createObjectURL(new Blob([blob], { type: name.endsWith(".js") ? "text/javascript" : "application/wasm" }));
    }
    const mod = await import(urls["transformers.min.js"]);
    mod.env.allowLocalModels = false;
    mod.env.backends.onnx.wasm.numThreads = 1;
    mod.env.backends.onnx.wasm.wasmPaths = { "ort-wasm-simd.wasm": urls["ort-wasm-simd.wasm"], "ort-wasm.wasm": urls["ort-wasm.wasm"] };
    stt.engine = mod; stt.engineKey = key;
    return mod;
  }

  /** Makes sure the folder can be used. Call straight from a tap, before other slow work. */
  async function sttReady() {
    if (stt.mode !== "folder") return true;
    if (stt.files) return true;
    if (!stt.dir) return false;
    const opts = { mode: "readwrite" };
    return (await stt.dir.queryPermission(opts)) === "granted" || (await stt.dir.requestPermission(opts)) === "granted";
  }

  async function sttTranscribe(pcm16k, report) {
    const mod = await sttLoadEngine(report);
    mod.env.useBrowserCache = false;
    mod.env.useCustomCache = true;
    mod.env.customCache = stt.mode === "folder" ? sttFolderCache : sttBrowserCache;
    report("Loading the model…");
    const asr = await mod.pipeline("automatic-speech-recognition", stt.model, {
      progress_callback: (p) => { if (p.status === "progress" && p.total) report(`Loading ${p.file.split("/").pop()}: ${Math.round(p.progress)}%`); }
    });
    report("Transcribing. The page may stop responding until it finishes.");
    await new Promise((r) => setTimeout(r, 60));
    try {
      const out = await asr(pcm16k, { return_timestamps: true, chunk_length_s: 30, stride_length_s: 5, ...(stt.model.endsWith(".en") ? {} : { task: "transcribe", language: stt.lang }) });
      const total = pcm16k.length / 16000;
      return (out.chunks || []).filter((c) => c.text.trim()).map((c) => ({ text: c.text.trim(), start: c.timestamp[0], end: Math.min(total, c.timestamp[1] ?? total) }));
    } finally { await asr.dispose?.(); }
  }

  /**
   * Builds the controls inside `host` and the settings dialog.
   * opts: { getAudio(): Float32Array at 16 kHz or null, onResult(lines), notify(text, kind) }
   */
  function mountSpeech(host, opts) {
    if (!host) return;
    if (!sttSupported()) { (host.closest("details, section") || host).hidden = true; return; }
    const canPick = "showDirectoryPicker" in window;
    const style = document.createElement("style");
    style.textContent = `.stt-dialog{width:min(460px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;border:1px solid var(--border-strong);border-radius:14px;background:var(--bg-surface);color:var(--text);padding:18px}
.stt-dialog::backdrop{background:rgba(0,0,0,.6)}.stt-dialog h2{margin:0 0 10px;font-size:15px}.stt-dialog label.opt{display:flex;gap:8px;margin:8px 0;align-items:flex-start}.stt-dialog .select{width:100%;margin:4px 0 8px}`;
    document.head.append(style);
    host.innerHTML = `<p class="note" data-stt="status"></p><div class="grid2"><button type="button" class="btn" data-stt="run">Transcribe audio</button><button type="button" class="btn" data-stt="settings">Speech settings</button></div><p class="note">PC only. Replaces the current lines; check the text and names afterwards.</p>`;
    const dlg = document.createElement("dialog");
    dlg.className = "stt-dialog";
    dlg.innerHTML = `<h2>Speech to text settings</h2>
      <label>Model<select class="select" data-stt="model">${STT_MODELS.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></label>
      <label data-stt="langRow">Spoken language<select class="select" data-stt="lang">${STT_LANGS.map((l) => `<option value="${l}">${l[0].toUpperCase() + l.slice(1)}</option>`).join("")}</select></label>
      <label class="opt"><input type="radio" name="sttMode" value="folder"><span><strong>Use a folder on this PC</strong><br><span class="note">${canPick ? "Downloads once into the folder, then reuses it. A folder you extracted yourself also works. Both apps can point to the same one." : "This browser can only read a folder you filled beforehand, and you choose it again after a reload."}</span></span></label>
      <div class="grid2"><button type="button" class="btn" data-stt="pick">Choose folder</button><span class="note" data-stt="folder"></span></div>
      <input type="file" webkitdirectory hidden data-stt="fallback">
      <label class="opt"><input type="radio" name="sttMode" value="browser"><span><strong>Install into this browser</strong><br><span class="note">Keeps the engine and model (40 to 80 MB and up) in this browser's storage. Clearing site data removes them.</span></span></label>
      <div class="grid2"><button type="button" class="btn" data-stt="clear">Remove from browser</button><button type="button" class="btn btn-primary" data-stt="close">Done</button></div>`;
    document.body.append(dlg);
    const q = (n) => host.querySelector(`[data-stt="${n}"]`) || dlg.querySelector(`[data-stt="${n}"]`);
    const show = () => {
      const where = stt.mode === "browser" ? "Stored in this browser." : stt.folderName ? `Folder: ${stt.folderName}` : "No folder chosen yet.";
      q("status").textContent = where;
      q("folder").textContent = stt.folderName || "None chosen";
      q("model").value = stt.model;
      q("lang").value = stt.lang;
      q("langRow").hidden = stt.model.endsWith(".en");
      dlg.querySelector(`[value="${stt.mode}"]`).checked = true;
    };
    q("settings").onclick = () => { show(); dlg.showModal(); };
    q("close").onclick = () => dlg.close();
    q("model").onchange = (e) => { stt.model = e.target.value; sttRemember(); show(); };
    q("lang").onchange = (e) => { stt.lang = e.target.value; sttRemember(); };
    dlg.addEventListener("change", (e) => { if (e.target.name === "sttMode") { stt.mode = e.target.value; sttRemember(); show(); } });
    q("pick").onclick = async () => {
      if (!canPick) return q("fallback").click();
      try {
        stt.dir = await window.showDirectoryPicker({ mode: "readwrite", id: "lipsync-speech" });
        stt.folderName = stt.dir.name; stt.mode = "folder"; sttRemember();
        await sttDb("readwrite", (s) => s.put(stt.dir, "dir")).catch(() => {});
        show();
      } catch (e) { if (e.name !== "AbortError") opts.notify(`Could not open that folder: ${e.message}`, "error"); }
    };
    q("fallback").onchange = (e) => {
      const list = [...e.target.files];
      if (!list.length) return;
      stt.folderName = list[0].webkitRelativePath.split("/")[0];
      stt.files = new Map(list.map((f) => [f.webkitRelativePath.split("/").slice(1).join("/"), f]));
      stt.dir = null; stt.mode = "folder"; sttRemember(); show();
    };
    q("clear").onclick = async () => {
      try { await sttClearBrowser(); stt.engine = null; opts.notify("Removed the speech files stored in this browser.", "success"); }
      catch (_) { opts.notify("This browser gives no access to that storage.", "error"); }
    };
    let running = false;
    q("run").onclick = async () => {
      if (running) return;
      if (!(await sttReady().catch(() => false))) { show(); dlg.showModal(); opts.notify("Choose a folder first, or switch to browser storage.", "error"); return; }
      const pcm = opts.getAudio();
      if (!pcm) return;
      running = true; q("run").disabled = true;
      const report = (t) => { q("status").textContent = t; };
      try {
        const lines = await sttTranscribe(pcm, report);
        if (!lines.length) throw new Error("No speech was recognised");
        opts.onResult(lines);
        opts.notify(`Transcribed ${lines.length} line${lines.length === 1 ? "" : "s"}.`, "success");
        show();
      } catch (e) {
        console.error(e);
        show();
        opts.notify(`Transcription failed: ${e.message}. Nothing was changed.`, "error");
      } finally { running = false; q("run").disabled = false; }
    };
    sttDb("readonly", (s) => s.get("dir")).then((h) => { if (h) { stt.dir = h; stt.folderName = h.name; } show(); }).catch(show);
    show();
  }
