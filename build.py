"""Assembles the standalone index.html from app-src/. Run: npm install, then python3 build.py [node_modules_dir] [assets_dir]"""
import base64, gzip, json, re, shutil, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "app-src"
STUDIO = ROOT / "studio-src"
NM = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / "node_modules")
ASSETS = Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / "public/assets/sample-mouths")
OUT = ROOT / "index.html"

# Standalone builds require ads by default; set False to retain an opt-in toggle.
ADS_COMPULSORY = True
sys.path.insert(0, str(SRC))
sys.path.insert(0, str(STUDIO))
import body

JS_ORDER = ["core", "tts", "speech", "stage", "timeline", "gestures", "blocks", "export", "blink", "script", "subtitles", "voice", "osvoice", "bridge", "whisper", "ui"]
used = {}

def ic(name, cls=""):
    svg = (NM / "lucide-static/icons" / f"{name}.svg").read_text()
    svg = re.sub(r"<!--.*?-->", "", svg, flags=re.S)
    svg = re.sub(r'\s(class|width|height)="[^"]*"', "", svg, count=3)
    svg = " ".join(svg.split()).replace("> <", "><")
    return svg.replace("<svg", f'<svg class="ic{" " + cls if cls else ""}" aria-hidden="true"', 1)

def data_url(path, mime):
    return f"data:{mime};base64," + base64.b64encode(path.read_bytes()).decode()


def json_script(id_, value):
    payload = json.dumps(value, ensure_ascii=False).replace("</", "<\\/")
    return f'<script type="application/json" id="{id_}">{payload}</script>'


LICENSE_TEXT = (ROOT / "LICENSES.txt").read_text(encoding="utf-8")
LICENSE_PAYLOAD = json_script("licenseData", LICENSE_TEXT)
ADS_BOOTSTRAP = f'<script>window.__STANDALONE_ADS_COMPULSORY = {str(ADS_COMPULSORY).lower()};</script>'

def dictionary():
    """CMU Pronouncing Dictionary as 'word PHONES' lines, gzipped."""
    src = (NM / "cmu-pronouncing-dictionary/index.js").read_text()
    words = {}
    for m in re.finditer(r"""^\s*['"]?([^'":\s]+)['"]?:\s*(['"])(.*?)\2,?\s*$""", src, re.M):
        word = m.group(1)
        if "(" not in word:
            words[word] = m.group(3)
    assert len(words) > 100000, f"dictionary parse failed: {len(words)}"
    text = "\n".join(f"{w} {p}" for w, p in words.items())
    return base64.b64encode(gzip.compress(text.encode(), 9, mtime=0)).decode(), len(words)

fonts = "".join(
    f'@font-face{{font-family:"{fam}";font-style:normal;font-weight:100 900;font-display:swap;src:url({data_url(NM / p, "font/woff2")}) format("woff2")}}\n'
    for fam, p in [("Inter Variable", "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"),
                   ("JetBrains Mono Variable", "@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2")])

art = {"mouths": {}, "heads": {}, "blinks": {}}
for p in sorted(ASSETS.glob("*.png")):
    group = "heads" if p.stem.startswith("head_") else "blinks" if p.stem.startswith("blink_") else "mouths"
    art[group][p.stem.lower() if group == "mouths" else p.stem] = data_url(p, "image/png")

markup = body.build(ic)
js = "\n".join((SRC / f"{n}.js").read_text() for n in JS_ORDER)
runtime_icons = ["play", "pause", "trash-2", "volume-2", "mic", "chevrons-down", "chevrons-up"]
icons = json.dumps({n: ic(n) for n in runtime_icons})
cmu, count = dictionary()
assert "</script" not in js.lower(), "script body would close the tag early"

favicon = "data:image/svg+xml," + "%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23ffa53d'/%3E%3Cpath d='M8 13v6M12 9v14M16 6v20M20 10v12M24 14v4' stroke='%231a0f02' stroke-width='2.4' stroke-linecap='round'/%3E%3C/svg%3E"

html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#12151c">
<title>Lip Sync Studio</title>
<link rel="icon" href="{favicon}">
<style>
{fonts}{(SRC / "styles.css").read_text()}</style>
</head>
<body>
{markup}
<!-- CMU Pronouncing Dictionary ({count} words), BSD licence, (c) Carnegie Mellon University. Icons: Lucide, ISC. Fonts: Inter and JetBrains Mono, SIL OFL. -->
<script type="application/octet-stream" id="cmuData">{cmu}</script>
<script type="application/json" id="assetData">{json.dumps(art)}</script>
<script type="application/json" id="iconData">{icons}</script>
{LICENSE_PAYLOAD}
{ADS_BOOTSTRAP}
<script type="module">
  const PRISTINE_HTML = "<!DOCTYPE html>\\n" + document.documentElement.outerHTML; // captured before the app touches the page
{js}
</script>
</body>
</html>
"""
OUT.write_text(html, encoding="utf-8")
(ROOT / ".build-check.mjs").write_text("const PRISTINE_HTML='';\n" + js, encoding="utf-8")
print(f"built {OUT} ({OUT.stat().st_size / 1e6:.2f} MB, {count} words)")

# ---- Audio Studio (second standalone page) ------------------------------------
import markup as studio_markup

def function_source(text, name):
    """One top-level function from a main-app source file (they close with a two-space brace)."""
    return re.search(rf"^  function {name}\([\s\S]*?^  }}", text, re.M).group(0)

core = (SRC / "core.js").read_text()
shared = "\n".join(function_source(core, n) for n in ("detectSpeechRegions", "timeStretch", "resampleLinear"))
subs = (SRC / "subtitles.js").read_text()
lame = (NM / "@breezystack/lamejs/dist/lamejs.iife.js").read_text()
studio_js = "\n".join([shared, subs, (SRC / "whisper.js").read_text(), (SRC / "tts.js").read_text()] + [(STUDIO / f"{n}.js").read_text() for n in ("dsp", "formats", "model", "io", "timeline", "spectro", "tools", "voicelab", "ui")])
names = ["play", "pause", "plus", "trash-2"]
studio_icons = json.dumps({n: ic(n) for n in names})
assert "</script" not in (studio_js + lame).lower()

studio_html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#12151c">
<title>Audio Studio</title>
<link rel="icon" href="{favicon}">
<style>
{fonts}{(SRC / "styles.css").read_text()}{(STUDIO / "studio.css").read_text()}</style>
</head>
<body>
{studio_markup.build(ic)}
<!-- CMU Pronouncing Dictionary ({count} words), BSD licence, (c) Carnegie Mellon University, used by text to speech. -->
<script type="application/octet-stream" id="cmuData">{cmu}</script>
<!-- MP3 encoder: @breezystack/lamejs 1.2.7 (LAME port), LGPL-3.0, source at https://github.com/gideonstele/lamejs. Icons: Lucide, ISC. Fonts: SIL OFL. -->
<script>
{lame}
</script>
{LICENSE_PAYLOAD}
{ADS_BOOTSTRAP}
<script type="module">
const ICONS = {studio_icons};
{studio_js}
</script>
</body>
</html>
"""
(ROOT / "audio-studio.html").write_text(studio_html, encoding="utf-8")
(ROOT / ".build-check-studio.mjs").write_text("const ICONS={};\n" + studio_js, encoding="utf-8")
print(f"built audio-studio.html ({len(studio_html) / 1e6:.2f} MB)")

# ---- Head Studio (third standalone page, phase two: icons + export) ------------
import importlib.util
HEAD = ROOT / "head-studio-src"
_spec = importlib.util.spec_from_file_location("head_markup", HEAD / "markup.py")
head_markup = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(head_markup)

head_app = (HEAD / "app.js").read_text(encoding="utf-8")
head_lib = (HEAD / "library/mouth-9dof.svg").read_text(encoding="utf-8")
head_icons = json.dumps({n: ic(n) for n in ["play", "pause"]})
head_app = (HEAD / "matte.js").read_text(encoding="utf-8") + "\n" + head_app
head_js = f"const HEAD_ICONS = {head_icons};\nconst LIB_SVG = {json.dumps(head_lib)};\n" + head_app
assert "</script" not in head_js.lower()

head_html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#12151c">
<title>Head Studio</title>
<link rel="icon" href="{favicon}">
<style>
{fonts}{(SRC / "styles.css").read_text()}{(HEAD / "studio.css").read_text()}</style>
</head>
<body>
{head_markup.build(ic)}
{LICENSE_PAYLOAD}
{ADS_BOOTSTRAP}
<script type="module">
{head_js}
</script>
</body>
</html>
"""
(ROOT / "head-studio.html").write_text(head_html, encoding="utf-8")
(ROOT / ".build-check-head.mjs").write_text("const HEAD_ICONS={};const LIB_SVG='';\n" + head_app, encoding="utf-8")
print(f"built head-studio.html ({len(head_html) / 1e6:.2f} MB)")


def copy_author_assets():
    """Keep optional author files beside each generated page."""
    names = ("Author.png", "author.png", "author.txt", "author", ".author")
    outputs = (OUT, ROOT / "audio-studio.html", ROOT / "head-studio.html")
    for name in names:
        source = ROOT / name
        if not source.is_file():
            continue
        for output in outputs:
            target = output.parent / name
            if source.resolve() != target.resolve():
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(source, target)


copy_author_assets()
