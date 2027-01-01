# Victory's studio suite: layout

| Path | Contents |
| --- | --- |
| `index.html`, `audio-studio.html`, `head-studio.html` | the built apps (generated; do not hand-edit) |
| `build.py` | builds the three apps |
| `app-src/` | Lip Sync Studio sources |
| `studio-src/` | Audio Studio sources |
| `head-studio-src/` | Head Studio sources, `library/`, `HEAD_STUDIO.md` |
| `tests/` | browser tests |
| `tools/` | `make_api_reference.py` |
| `public/`, `package.json` | build assets and dependencies |
| `.github/workflows/unpack-zip.yml` | unpacks an uploaded zip into the repository |
| `.suite-manifest` | marks a zip as a complete copy of the project |

Read order: `AGENT_HANDOVER.md`, `AGENTS.md`, `API_REFERENCE.md`, `CONVERSATION_LOG.md`.

Build: `npm install`, then `python3 build.py`.

The React files under `src/`, `vite.config.ts` and `tsconfig.json` are unused stubs from the original template.
