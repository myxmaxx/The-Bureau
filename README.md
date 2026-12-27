# The Bureau

A world-news registry read from non-Western desks: what they are leading with each morning.
Headlines link to the publishers. Their summaries are not published here.

| Folder | What it holds |
|---|---|
| `site/` | The page, its styles and scripts, the app icon and the offline copy (`sw.js`) |
| `edition/` | The latest edition, in parts. `meta.json` is written last and starts the build |
| `scripts/` | `export-edition.mjs` prepares an edition for publishing; `build.mjs` puts the page together and draws the icon |
| `tools/` | The editor's tools: source lists, ranking and history. A copy for now; the working copy is still in Claude |

Build it with `node scripts/build.mjs` (Node 20 or later, nothing to install); the page appears in `dist/`.

No keys or passwords belong in this repo. Use GitHub's encrypted secrets.
