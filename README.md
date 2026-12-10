# Junior (Jr.) prototype

The shared, interactive prototype of Junior: one Vite + React + TypeScript app, Hebrew RTL.
Team rules are in [`CLAUDE.md`](CLAUDE.md); shared product context is in [`context/`](context/).

## Run it on your Mac

1. Install [Node.js](https://nodejs.org) (LTS) once.
2. In this folder: `npm install` (once), then `npm run dev`.
3. Open http://127.0.0.1:5173. The start page lists every screen.

Edits to files show up in the browser immediately. `npm run build` checks the code and builds
the static site into `dist/`.

## Where things go

- A screen: `screens/<NN-name>/index.tsx` (default export) + `<name>.css`. It appears on the
  start page and at `#/screens/<NN-name>` automatically.
- Shared components: `src/components/`, listed in `design-system/components/README.md`.
- Design tokens: `design-system/tokens/*.json` → generated CSS variables (`npm run tokens`).
- Handing work to a teammate: run `/handoff` in Claude Code; notes go to `handoffs/`.
