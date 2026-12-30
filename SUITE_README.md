# Victory's studio suite: zip contents

Project layout (mirrors the project folder):
- index.html, audio-studio.html, head-studio.html: built apps (generated; do not hand-edit)
- build.py: builds the three HTML files from the source folders
- app-src/: Lip Sync Studio sources
- studio-src/: Audio Studio sources
- head-studio-src/: Head Studio sources (app.js, markup.py, studio.css, library/, HEAD_STUDIO.md)
- public/ and package.json: build assets and dependencies (if present)
- *.md at root: AGENT_HANDOVER.md, AGENTS.md, API_REFERENCE.md, API_BOOKMARKS.md, CONVERSATION_LOG.md, IMPLEMENTATION_PLANS_ARCHIVE.md, README.md, TUTORIAL.md, CHANGELOG.md

Read order: AGENT_HANDOVER.md, AGENTS.md, API_REFERENCE.md, CONVERSATION_LOG.md.
Build: npm install (for node_modules), then python3 build.py.
